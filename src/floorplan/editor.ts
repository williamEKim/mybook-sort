import { addItem, setItemTemplate, moveBy, overlappingIds, rectOf, removeItem, replaceItem, resize, resizeCanvas, rotate, setRect } from "./geometry";
import { MAX_CANVAS, MAX_LABEL, MIN_CANVAS, type Floor, type FloorItem, type TemplateRef } from "./types";

// Floor plan editor: an SVG canvas on a grid plus a small form for the selected item. It edits one Floor
// and reports every change through onChange; it never touches storage. Everything can also be done
// from the keyboard or the number fields, so it works without precise touch dragging.

export interface FloorPlanStrings {
  title: string; add: string; undo: string; redo: string; floorName: string; columns: string; rows: string;
  label: string; x: string; y: string; width: string; height: string; rotate: string; remove: string;
  defaultItem: string; overlap: string; hint: string; itemAria: string; resizeAria: string; none: string;
  type: string; noType: string; missingType: string;
}

export const EN_STRINGS: FloorPlanStrings = {
  title: "Floor plan", add: "Add bookcase", undo: "Undo", redo: "Redo", floorName: "Floor name", columns: "Columns", rows: "Rows",
  label: "Name", x: "Column", y: "Row", width: "Width", height: "Height", rotate: "Rotate", remove: "Remove",
  defaultItem: "Bookcase", overlap: "{n} items overlap", hint: "Drag to move, drag the corner to resize. Keyboard: arrows move, Shift+arrows resize, R rotates, Delete removes.",
  itemAria: "{label}: column {x}, row {y}, {w} by {h}", resizeAria: "Resize {label}", none: "Select a bookcase to edit it.",
  type: "Bookcase type", noType: "(not chosen)", missingType: "(deleted type)",
};

export interface EditorOptions {
  floor: Floor;
  onChange: (floor: Floor) => void;
  onSelect?: (id: string | null) => void;
  strings?: Partial<FloorPlanStrings>;
  newId?: () => string;
  /** Bookcase types to choose from (see src/bookcase). Without any, the type field is hidden. */
  templates?: TemplateRef[];
}

export interface FloorPlanEditor {
  setFloor(floor: Floor): void;
  getFloor(): Floor;
  select(id: string | null): void;
  setTemplates(list: TemplateRef[]): void;
  destroy(): void;
}

const CELL = 40; // svg units per grid cell (only affects the viewBox)
const SVG_NS = "http://www.w3.org/2000/svg";
const HISTORY_LIMIT = 100;
let instance = 0;

type Drag = { kind: "move" | "resize"; id: string; base: Floor; startItem: FloorItem; sx: number; sy: number; moved: boolean };

export function createFloorPlanEditor(host: HTMLElement, opts: EditorOptions): FloorPlanEditor {
  const t: FloorPlanStrings = { ...EN_STRINGS, ...opts.strings };
  const uid = `fp${++instance}`;
  const newId = opts.newId ?? (() => (globalThis.crypto?.randomUUID?.() ?? `i${Date.now()}${Math.random().toString(16).slice(2)}`));
  let floor = opts.floor;
  let selected: string | null = null;
  let undoStack: Floor[] = [];
  let redoStack: Floor[] = [];
  let drag: Drag | null = null;
  let lastK = 1;
  let templates: TemplateRef[] = opts.templates ?? [];
  let lastTemplate: string | undefined = undefined; // new bookcases start with the type chosen last

  host.classList.add("fp");
  host.innerHTML = `
    <div class="fp-bar">
      <button type="button" class="primary small" data-act="add"></button>
      <button type="button" class="small" data-act="undo"></button>
      <button type="button" class="small" data-act="redo"></button>
      <span class="fp-warn" role="status" aria-live="polite"></span>
    </div>
    <div class="fp-canvas"><svg class="fp-svg" role="group" tabindex="-1"></svg>
      <div class="fp-quick" role="toolbar" hidden><button type="button" class="small" data-act="rotate"></button><button type="button" class="small danger" data-act="remove"></button></div></div>
    <p class="fp-hint"></p>
    <div class="fp-panels">
      <fieldset class="fp-panel fp-item"><legend></legend>
        <p class="fp-none"></p>
        <div class="fp-form">
          <label><span data-t="label"></span><input data-f="label" type="text" maxlength="${MAX_LABEL}" /></label>
          <label class="fp-type"><span data-t="type"></span><select data-f="templateId"></select></label>
          <label><span data-t="x"></span><input data-f="x" type="number" step="1" min="0" /></label>
          <label><span data-t="y"></span><input data-f="y" type="number" step="1" min="0" /></label>
          <label><span data-t="width"></span><input data-f="w" type="number" step="1" min="1" /></label>
          <label><span data-t="height"></span><input data-f="h" type="number" step="1" min="1" /></label>
          <div class="fp-form-btns">
            <button type="button" class="small" data-act="rotate"></button>
            <button type="button" class="small danger" data-act="remove"></button>
          </div>
        </div>
      </fieldset>
      <fieldset class="fp-panel fp-canvas-settings"><legend></legend>
        <label><span data-t="floorName"></span><input data-c="name" type="text" maxlength="${MAX_LABEL}" /></label>
        <label><span data-t="columns"></span><input data-c="cols" type="number" step="1" min="${MIN_CANVAS}" max="${MAX_CANVAS}" /></label>
        <label><span data-t="rows"></span><input data-c="rows" type="number" step="1" min="${MIN_CANVAS}" max="${MAX_CANVAS}" /></label>
      </fieldset>
    </div>`;
  const q = <T extends Element>(sel: string) => host.querySelector(sel) as T;
  const svg = q<SVGSVGElement>(".fp-svg");
  const warnEl = q<HTMLElement>(".fp-warn");
  const itemPanel = q<HTMLElement>(".fp-item");
  const noneEl = q<HTMLElement>(".fp-none");
  const formEl = q<HTMLElement>(".fp-form");
  host.querySelectorAll<HTMLElement>("[data-t]").forEach((el) => (el.textContent = t[el.dataset.t as keyof FloorPlanStrings]));
  q(".fp-bar [data-act=add]").textContent = t.add;
  q(".fp-bar [data-act=undo]").textContent = t.undo;
  q(".fp-bar [data-act=redo]").textContent = t.redo;
  q(".fp-form [data-act=rotate]").textContent = t.rotate;
  q(".fp-quick [data-act=rotate]").textContent = t.rotate;
  q(".fp-quick [data-act=remove]").textContent = t.remove;
  q(".fp-form [data-act=remove]").textContent = t.remove;
  q(".fp-quick").setAttribute("aria-label", t.title);
  q(".fp-hint").textContent = t.hint;
  noneEl.textContent = t.none;
  q(".fp-item legend").textContent = t.defaultItem;
  q(".fp-canvas-settings legend").textContent = t.title;
  svg.setAttribute("aria-label", t.title);

  const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
  const current = () => floor.items.find((i) => i.id === selected) ?? null;

  function el<K extends string>(name: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElement {
    const e = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    parent?.appendChild(e);
    return e;
  }

  function render(): void {
    const hadFocus = svg.contains(document.activeElement);
    const W = floor.cols * CELL;
    const H = floor.rows * CELL;
    const widthPx = svg.getBoundingClientRect().width;
    const k = widthPx > 0 ? W / widthPx : 1; // svg units per screen pixel: sizes below are given in px so they stay usable on small screens
    lastK = k;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.style.setProperty("--fp-cols", String(floor.cols)); // CSS keeps every cell at least 28px wide; a narrower screen scrolls the canvas, not the page
    svg.replaceChildren();
    el("rect", { class: "fp-bg", x: 0, y: 0, width: W, height: H }, svg);
    let minor = "";
    let major = "";
    for (let c = 1; c < floor.cols; c++) (c % 5 === 0 ? (major += `M${c * CELL} 0V${H}`) : (minor += `M${c * CELL} 0V${H}`));
    for (let r = 1; r < floor.rows; r++) (r % 5 === 0 ? (major += `M0 ${r * CELL}H${W}`) : (minor += `M0 ${r * CELL}H${W}`));
    el("path", { class: "fp-grid", d: minor }, svg);
    el("path", { class: "fp-grid fp-grid-major", d: major }, svg);
    el("rect", { class: "fp-frame", x: 0, y: 0, width: W, height: H }, svg);

    const over = overlappingIds(floor.items);
    for (const item of floor.items) {
      const r = rectOf(item);
      const g = el("g", {
        class: `fp-item-g${item.id === selected ? " sel" : ""}${over.has(item.id) ? " over" : ""}`,
        "data-id": item.id, tabindex: 0, role: "button",
        "aria-label": fmt(t.itemAria, { label: item.label, x: item.x + 1, y: item.y + 1, w: r.w, h: r.h }),
        "aria-pressed": item.id === selected ? "true" : "false",
      }, svg);
      const typeName = item.templateId ? templates.find((x) => x.id === item.templateId)?.name : undefined;
      if (typeName) el("title", {}, g).textContent = typeName;
      const px = r.x * CELL, py = r.y * CELL, pw = r.w * CELL, ph = r.h * CELL;
      const clip = el("clipPath", { id: `${uid}-${item.id}` }, g);
      el("rect", { x: px, y: py, width: pw, height: ph }, clip);
      el("rect", { class: "fp-rect", x: px + 1, y: py + 1, width: pw - 2, height: ph - 2, rx: 4 }, g);
      const text = el("text", { class: "fp-text", x: px + pw / 2, y: py + ph / 2, "font-size": 13 * k, "clip-path": `url(#${uid}-${item.id})` }, g);
      text.textContent = item.label;
      if (over.has(item.id)) {
        const w = el("text", { class: "fp-over-mark", x: px + pw - 5 * k, y: py + 14 * k, "font-size": 14 * k }, g);
        w.textContent = "!";
      }
      if (item.id === selected) {
        // A transparent 30px hit area around a 14px visible square, both in screen pixels.
        const cx = px + pw - 8 * k;
        const cy = py + ph - 8 * k;
        el("rect", { class: "fp-handle-hit", "data-handle": "se", x: cx - 15 * k, y: cy - 15 * k, width: 30 * k, height: 30 * k }, g);
        el("rect", { class: "fp-handle", "data-handle": "se", x: cx - 7 * k, y: cy - 7 * k, width: 14 * k, height: 14 * k, rx: 3 * k, role: "img", "aria-label": fmt(t.resizeAria, { label: item.label }) }, g);
      }
    }
    warnEl.textContent = over.size ? fmt(t.overlap, { n: over.size }) : "";
    q<HTMLButtonElement>(".fp-bar [data-act=undo]").disabled = undoStack.length === 0;
    q<HTMLButtonElement>(".fp-bar [data-act=redo]").disabled = redoStack.length === 0;
    updatePanels();
    updateQuickBar();
    if (hadFocus) {
      // Keep keyboard focus inside the editor (after Delete or Undo the focused item may be gone), so shortcuts keep working.
      const target = (selected && svg.querySelector<SVGElement>(`[data-id="${CSS.escape(selected)}"]`)) || svg;
      target.focus({ preventScroll: true });
    }
  }

  // Small Rotate / Remove bar that floats above the selected bookcase (below it when there is no room above), like a text-selection menu.
  function updateQuickBar(): void {
    const bar = q<HTMLElement>(".fp-quick");
    const item = current();
    if (!item || drag?.moved) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    const px = cellPx();
    const r = rectOf(item);
    const w = bar.offsetWidth;
    const h = bar.offsetHeight;
    const maxLeft = Math.max(0, svg.getBoundingClientRect().width - w);
    const left = Math.min(maxLeft, Math.max(0, (r.x + r.w / 2) * px - w / 2));
    const above = r.y * px - h - 6;
    const top = above >= 0 ? above : (r.y + r.h) * px + 6;
    bar.style.left = `${Math.round(left)}px`;
    bar.style.top = `${Math.round(top)}px`;
  }

  function fillTypeSelect(item: FloorItem): void {
    const sel = q<HTMLSelectElement>("[data-f=templateId]");
    const known = !item.templateId || templates.some((x) => x.id === item.templateId);
    const opts2: [string, string][] = [["", t.noType], ...templates.map((x): [string, string] => [x.id, x.name || x.id])];
    if (!known) opts2.push([item.templateId as string, t.missingType]);
    sel.replaceChildren(...opts2.map(([v, label]) => Object.assign(document.createElement("option"), { value: v, textContent: label })));
    sel.value = item.templateId ?? "";
    q<HTMLElement>(".fp-type").hidden = templates.length === 0 && !item.templateId;
  }

  // Fields only change after a committed edit (never while typing), so they can always be overwritten.
  function setField(input: HTMLInputElement, value: string) {
    input.value = value;
  }
  function updatePanels(): void {
    const item = current();
    noneEl.hidden = !!item;
    formEl.hidden = !item;
    itemPanel.classList.toggle("fp-empty", !item);
    if (item) {
      const r = rectOf(item);
      const f = (n: string) => q<HTMLInputElement>(`[data-f=${n}]`);
      setField(f("label"), item.label);
      fillTypeSelect(item);
      setField(f("x"), String(r.x));
      setField(f("y"), String(r.y));
      setField(f("w"), String(r.w));
      setField(f("h"), String(r.h));
      f("x").max = String(floor.cols - r.w);
      f("y").max = String(floor.rows - r.h);
      f("w").max = String(floor.cols);
      f("h").max = String(floor.rows);
    }
    setField(q<HTMLInputElement>("[data-c=name]"), floor.name);
    setField(q<HTMLInputElement>("[data-c=cols]"), String(floor.cols));
    setField(q<HTMLInputElement>("[data-c=rows]"), String(floor.rows));
  }

  /** Records a finished change in the undo history and reports it. */
  function commit(next: Floor, base: Floor = floor): void {
    if (next === base) return;
    undoStack.push(base);
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    redoStack = [];
    floor = next;
    render();
    opts.onChange(floor);
  }
  function setSelected(id: string | null, notify = true): void {
    if (selected === id) return;
    selected = id;
    render();
    if (notify) opts.onSelect?.(id);
  }
  function undo(): void {
    const prev = undoStack.pop();
    if (!prev) return;
    redoStack.push(floor);
    floor = prev;
    if (selected && !floor.items.some((i) => i.id === selected)) setSelected(null);
    render();
    opts.onChange(floor);
  }
  function redo(): void {
    const next = redoStack.pop();
    if (!next) return;
    undoStack.push(floor);
    floor = next;
    if (selected && !floor.items.some((i) => i.id === selected)) setSelected(null);
    render();
    opts.onChange(floor);
  }

  function addNew(): void {
    const id = newId();
    const n = floor.items.length + 1;
    const added = addItem(floor, id, `${t.defaultItem} ${n}`, 2, 1);
    const withType = lastTemplate && templates.some((x) => x.id === lastTemplate) ? { ...added, items: added.items.map((i) => (i.id === id ? setItemTemplate(i, lastTemplate ?? null) : i)) } : added;
    commit(withType);
    setSelected(id);
  }
  function applyItem(next: FloorItem): void {
    commit(replaceItem(floor, next));
  }
  function removeSelected(): void {
    if (!selected) return;
    const id = selected;
    selected = null;
    commit(removeItem(floor, id));
    opts.onSelect?.(null);
  }

  // ---- pointer dragging ----
  const cellPx = () => svg.getBoundingClientRect().width / floor.cols || 1;
  const canvasEl = svg.parentElement as HTMLElement;
  let pan: { x: number; left: number } | null = null;
  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as Element;
    const g = target.closest<SVGElement>("[data-id]");
    if (!g) {
      setSelected(null);
      // touch-action is pan-y on the svg (so a touched bookcase can be dragged), so sideways panning of the wide canvas is done here
      pan = { x: e.clientX, left: canvasEl.scrollLeft }; // mouse too: devtools phone emulation and desktop narrow windows
      svg.setPointerCapture(e.pointerId);
      return;
    }
    const id = g.dataset.id as string;
    const item = floor.items.find((i) => i.id === id);
    if (!item) return;
    const isHandle = !!target.closest("[data-handle]");
    drag = { kind: isHandle ? "resize" : "move", id, base: floor, startItem: item, sx: e.clientX, sy: e.clientY, moved: false };
    svg.setPointerCapture(e.pointerId);
    if (selected !== id) setSelected(id);
    svg.querySelector<SVGElement>(`[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); // so arrow keys work right after a click
    e.preventDefault();
  };
  const onPointerMove = (e: PointerEvent) => {
    if (pan) canvasEl.scrollLeft = pan.left - (e.clientX - pan.x);
    if (!drag) return;
    const px = cellPx();
    const dx = Math.round((e.clientX - drag.sx) / px);
    const dy = Math.round((e.clientY - drag.sy) / px);
    const next = drag.kind === "move" ? moveBy(drag.startItem, dx, dy, floor.cols, floor.rows) : resize(drag.startItem, "se", dx, dy, floor.cols, floor.rows);
    const cur = floor.items.find((i) => i.id === drag!.id);
    if (cur && (cur.x !== next.x || cur.y !== next.y || cur.w !== next.w || cur.h !== next.h)) {
      floor = replaceItem(floor, next);
      drag.moved = true;
      render();
    }
  };
  const endDrag = (cancel: boolean) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    if (cancel) {
      floor = d.base;
      render();
      return;
    }
    const finished = floor;
    floor = d.base; // commit() pushes the pre-drag floor to history
    commit(finished, d.base);
  };
  const onPointerUp = () => {
    pan = null;
    endDrag(false);
  };
  const onPointerCancel = () => {
    pan = null;
    endDrag(true);
  };

  // ---- keyboard ----
  const onKeyDown = (e: KeyboardEvent) => {
    const inField = (e.target as Element).closest("input, textarea, select");
    if ((e.ctrlKey || e.metaKey) && !inField && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !inField && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
      return;
    }
    const g = (e.target as Element).closest<SVGElement>("[data-id]");
    if (!g || inField) return;
    const id = g.dataset.id as string;
    const item = floor.items.find((i) => i.id === id);
    if (!item) return;
    if (selected !== id) setSelected(id);
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      return;
    }
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (e.key in arrows) {
      e.preventDefault();
      const [dx, dy] = arrows[e.key];
      applyItem(e.shiftKey ? resize(item, "se", dx, dy, floor.cols, floor.rows) : moveBy(item, dx, dy, floor.cols, floor.rows));
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      applyItem(rotate(item, floor.cols, floor.rows));
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeSelected();
    } else if (e.key === "Escape") {
      setSelected(null);
    }
  };

  // ---- panels and toolbar ----
  const onClick = (e: Event) => {
    const act = (e.target as Element).closest<HTMLElement>("[data-act]")?.dataset.act;
    if (act === "add") addNew();
    else if (act === "undo") undo();
    else if (act === "redo") redo();
    else if (act === "rotate") {
      const item = current();
      if (item) applyItem(rotate(item, floor.cols, floor.rows));
    } else if (act === "remove") removeSelected();
  };
  const onChangeField = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const item = current();
    if (input.dataset.f && item) {
      if (input.dataset.f === "templateId") {
        lastTemplate = input.value || undefined;
        applyItem(setItemTemplate(item, input.value || null));
        return;
      }
      if (input.dataset.f === "label") {
        applyItem({ ...item, label: input.value.trim().slice(0, MAX_LABEL) });
        return;
      }
      const r = rectOf(item);
      const v = Number(input.value);
      if (!Number.isFinite(v)) return updatePanels();
      applyItem(setRect(item, { ...r, [input.dataset.f]: v }, floor.cols, floor.rows));
      updatePanels(); // also shows the clamped value when the typed one was out of range
    } else if (input.dataset.c) {
      if (input.dataset.c === "name") commit({ ...floor, name: input.value.trim().slice(0, MAX_LABEL) });
      else {
        const v = Number(input.value);
        if (!Number.isFinite(v)) return updatePanels();
        commit(resizeCanvas(floor, input.dataset.c === "cols" ? v : floor.cols, input.dataset.c === "rows" ? v : floor.rows));
      }
      updatePanels();
    }
  };

  // Touching a bookcase must drag it, not scroll the page; touching the empty canvas still scrolls (touch-action: pan-y).
  const onTouchStart = (e: TouchEvent) => {
    if ((e.target as Element).closest("[data-id]")) e.preventDefault();
  };
  svg.addEventListener("touchstart", onTouchStart, { passive: false });
  // Redraw when the canvas gets a different on-screen width (window resize, rotation) so handles and text keep their pixel size.
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => {
    const w = svg.getBoundingClientRect().width;
    if (w > 0 && Math.abs(floor.cols * CELL / w - lastK) > 0.02) render();
  }) : null;
  ro?.observe(svg);
  svg.addEventListener("pointerdown", onPointerDown);
  svg.addEventListener("pointermove", onPointerMove);
  svg.addEventListener("pointerup", onPointerUp);
  svg.addEventListener("pointercancel", onPointerCancel);
  host.addEventListener("keydown", onKeyDown);
  host.addEventListener("click", onClick);
  host.addEventListener("change", onChangeField);
  render();

  return {
    setFloor(next) {
      floor = next;
      undoStack = [];
      redoStack = [];
      if (selected && !next.items.some((i) => i.id === selected)) selected = null;
      render();
    },
    getFloor: () => floor,
    setTemplates(list) {
      templates = list;
      render();
    },
    select(id) {
      setSelected(id, false);
    },
    destroy() {
      ro?.disconnect();
      svg.removeEventListener("touchstart", onTouchStart);
      svg.removeEventListener("pointerdown", onPointerDown);
      svg.removeEventListener("pointermove", onPointerMove);
      svg.removeEventListener("pointerup", onPointerUp);
      svg.removeEventListener("pointercancel", onPointerCancel);
      host.removeEventListener("keydown", onKeyDown);
      host.removeEventListener("click", onClick);
      host.removeEventListener("change", onChangeField);
      host.replaceChildren();
      host.classList.remove("fp");
    },
  };
}
