import { arrowDownIcon, arrowUpIcon, closeIcon, minusIcon, plusIcon } from "../icons";
import { addTier, applyCounts, labelsOf, moveTier, parseShorthand, removeTier, removedCellIds, setCellCount, setName, setNumbering, shorthand } from "./model";
import { MAX_CELLS, MAX_NAME, MAX_TIERS, type Template } from "./types";

// Bookcase template editor: a live picture of the bookcase plus a form. It edits one Template and reports every
// change through onChange; it never touches storage. Cells that books point at can be passed in `usage`, so that
// removing them asks first.

export interface BookcaseStrings {
  name: string; numbering: string; bottomUp: string; topDown: string; quick: string; quickHint: string; quickBad: string;
  tier: string; cells: string; addTier: string; removeTier: string; moveUp: string; moveDown: string; more: string; fewer: string;
  undo: string; redo: string; previewAria: string; tierAria: string; cellAria: string; legend: string; confirmRemove: string; used: string;
}

export const EN_STRINGS: BookcaseStrings = {
  name: "Bookcase type name", numbering: "Tier numbering", bottomUp: "Bottom shelf is 1", topDown: "Top shelf is 1",
  quick: "Quick layout", quickHint: "Cells per tier from the top, e.g. 3,2,3", quickBad: "Use 1 to 12 numbers between 1 and 12, like 3,2,3.",
  tier: "Tier {n}", cells: "Cells", addTier: "Add tier", removeTier: "Remove tier {n}", moveUp: "Move tier {n} up", moveDown: "Move tier {n} down",
  more: "Add a cell to tier {n}", fewer: "Remove a cell from tier {n}", undo: "Undo", redo: "Redo",
  previewAria: "{name}: {tiers} tiers, cells per tier from the top: {counts}", tierAria: "Tier {n}", cellAria: "Tier {t}, cell {c}",
  legend: "Tiers are numbered {dir}, cells from left to right.", confirmRemove: "{n} book(s) are placed in the cells you are removing. Remove them anyway?", used: "{n} book(s)",
};

export interface EditorOptions {
  template: Template;
  onChange: (template: Template) => void;
  strings?: Partial<BookcaseStrings>;
  /** Number of books per cell id; shown in the preview and used to ask before removing a cell. */
  usage?: Record<string, number>;
  /** Called before cells that hold books are removed. Default: window.confirm. */
  confirmRemove?: (bookCount: number) => boolean;
  newId?: () => string;
}

export interface BookcaseEditor {
  setTemplate(template: Template): void;
  getTemplate(): Template;
  setUsage(usage: Record<string, number>): void;
  destroy(): void;
}

const HISTORY_LIMIT = 100;
let instance = 0;

export function createBookcaseEditor(host: HTMLElement, opts: EditorOptions): BookcaseEditor {
  const t: BookcaseStrings = { ...EN_STRINGS, ...opts.strings };
  const uid = `bc${++instance}`;
  const newId = opts.newId ?? (() => globalThis.crypto?.randomUUID?.() ?? `i${Date.now()}${Math.random().toString(16).slice(2)}`);
  let tpl = opts.template;
  let usage = opts.usage ?? {};
  let undoStack: Template[] = [];
  let redoStack: Template[] = [];

  const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
  const confirmRemove = opts.confirmRemove ?? ((n: number) => globalThis.confirm(fmt(t.confirmRemove, { n })));

  host.classList.add("bc");
  host.innerHTML = `
    <div class="bc-bar">
      <button type="button" class="small" data-act="undo"></button>
      <button type="button" class="small" data-act="redo"></button>
      <span class="bc-warn" role="status" aria-live="polite"></span>
    </div>
    <div class="bc-body">
      <div class="bc-side">
        <div class="bc-preview" role="img"></div>
        <p class="bc-hint"></p>
      </div>
      <div class="bc-form">
        <label class="bc-field"><span class="bc-name-l"></span><input type="text" class="bc-name" maxlength="${MAX_NAME}" /></label>
        <label class="bc-field"><span class="bc-num-l"></span>
          <select class="bc-num"><option value="bottom-up"></option><option value="top-down"></option></select></label>
        <label class="bc-field"><span class="bc-quick-l"></span><input type="text" class="bc-quick" inputmode="text" autocomplete="off" aria-describedby="${uid}-qh" /></label>
        <p class="bc-hint" id="${uid}-qh"></p>
        <ul class="bc-tiers"></ul>
        <button type="button" class="small" data-act="add-tier"></button>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(s: string) => host.querySelector(s) as T;
  const preview = q(".bc-preview");
  const tiersEl = q(".bc-tiers");
  const nameIn = q<HTMLInputElement>(".bc-name");
  const numSel = q<HTMLSelectElement>(".bc-num");
  const quickIn = q<HTMLInputElement>(".bc-quick");
  const warn = q(".bc-warn");
  q(".bc-name-l").textContent = t.name;
  q(".bc-num-l").textContent = t.numbering;
  q(".bc-quick-l").textContent = t.quick;
  q(`#${uid}-qh`).textContent = t.quickHint;
  numSel.options[0].textContent = t.bottomUp;
  numSel.options[1].textContent = t.topDown;
  q<HTMLElement>('[data-act="undo"]').textContent = t.undo;
  q<HTMLElement>('[data-act="redo"]').textContent = t.redo;
  q<HTMLElement>('[data-act="add-tier"]').textContent = t.addTier;

  function render(): void {
    const focusKey = (document.activeElement as HTMLElement | null)?.dataset?.k;
    const inHost = host.contains(document.activeElement);
    const labels = labelsOf(tpl);
    const counts = tpl.tiers.map((x) => x.cells.length);
    preview.setAttribute("aria-label", fmt(t.previewAria, { name: tpl.name, tiers: counts.length, counts: counts.join(", ") }));
    preview.replaceChildren(
      ...labels.map((l) => {
        const row = document.createElement("div");
        row.className = "bc-tier";
        row.setAttribute("aria-label", fmt(t.tierAria, { n: l.tier }));
        const num = document.createElement("span");
        num.className = "bc-tier-n";
        num.textContent = String(l.tier);
        row.append(num);
        const cells = document.createElement("div");
        cells.className = "bc-cells";
        for (const c of l.cells) {
          const cell = document.createElement("div");
          cell.className = "bc-cell";
          cell.dataset.id = c.id;
          cell.setAttribute("aria-label", fmt(t.cellAria, { t: l.tier, c: c.cell }));
          const n = document.createElement("span");
          n.textContent = String(c.cell);
          cell.append(n);
          const used = usage[c.id] ?? 0;
          if (used > 0) {
            cell.classList.add("used");
            const badge = document.createElement("small");
            badge.textContent = String(used);
            badge.title = fmt(t.used, { n: used });
            cell.append(badge);
          }
          cells.append(cell);
        }
        row.append(cells);
        return row;
      }),
    );
    q(".bc-hint").textContent = fmt(t.legend, { dir: tpl.numbering === "bottom-up" ? t.bottomUp.toLowerCase() : t.topDown.toLowerCase() });

    tiersEl.replaceChildren(
      ...labels.map((l, i) => {
        const li = document.createElement("li");
        li.className = "bc-tier-row";
        li.dataset.tier = l.tierId;
        const name = document.createElement("span");
        name.className = "bc-tier-name";
        name.textContent = fmt(t.tier, { n: l.tier });
        const mk = (act: string, icon: SVGSVGElement, aria: string, disabled: boolean) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "small icon-btn";
          b.dataset.act = act;
          b.dataset.tier = l.tierId;
          b.dataset.k = `${l.tierId}:${act}`;
          b.append(icon);
          b.setAttribute("aria-label", aria);
          b.disabled = disabled;
          return b;
        };
        const count = document.createElement("input");
        count.type = "number";
        count.min = "1";
        count.max = String(MAX_CELLS);
        count.value = String(l.cells.length);
        count.dataset.act = "count";
        count.dataset.tier = l.tierId;
        count.dataset.k = `${l.tierId}:count`;
        count.setAttribute("aria-label", `${fmt(t.tier, { n: l.tier })}: ${t.cells}`);
        const grp = document.createElement("span");
        grp.className = "bc-count";
        grp.append(mk("fewer", minusIcon(), fmt(t.fewer, { n: l.tier }), l.cells.length <= 1), count, mk("more", plusIcon(), fmt(t.more, { n: l.tier }), l.cells.length >= MAX_CELLS));
        const tools = document.createElement("span");
        tools.className = "bc-tools";
        tools.append(
          mk("up", arrowUpIcon(), fmt(t.moveUp, { n: l.tier }), i === 0),
          mk("down", arrowDownIcon(), fmt(t.moveDown, { n: l.tier }), i === labels.length - 1),
          Object.assign(mk("remove", closeIcon(), fmt(t.removeTier, { n: l.tier }), labels.length <= 1), { className: "small icon-btn danger" }),
        );
        li.append(name, grp, tools);
        return li;
      }),
    );
    if (document.activeElement !== nameIn) nameIn.value = tpl.name;
    numSel.value = tpl.numbering;
    if (document.activeElement !== quickIn) quickIn.value = shorthand(tpl);
    (q('[data-act="add-tier"]') as HTMLButtonElement).disabled = tpl.tiers.length >= MAX_TIERS;
    (q('[data-act="undo"]') as HTMLButtonElement).disabled = !undoStack.length;
    (q('[data-act="redo"]') as HTMLButtonElement).disabled = !redoStack.length;
    if (inHost && focusKey) {
      const again = host.querySelector<HTMLElement>(`[data-k="${CSS.escape(focusKey)}"]`);
      if (again && !(again as HTMLButtonElement).disabled) again.focus({ preventScroll: true });
    }
  }

  function commit(next: Template): void {
    if (next === tpl) return;
    const lost = removedCellIds(tpl, next).reduce((s, id) => s + (usage[id] ?? 0), 0);
    if (lost > 0 && !confirmRemove(lost)) {
      render(); // put the form back to what is stored
      return;
    }
    undoStack.push(tpl);
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    redoStack = [];
    tpl = next;
    warn.textContent = "";
    render();
    opts.onChange(tpl);
  }
  function undo(): void {
    const prev = undoStack.pop();
    if (!prev) return;
    redoStack.push(tpl);
    tpl = prev;
    render();
    opts.onChange(tpl);
  }
  function redo(): void {
    const next = redoStack.pop();
    if (!next) return;
    undoStack.push(tpl);
    tpl = next;
    render();
    opts.onChange(tpl);
  }

  const onClick = (e: Event) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-act]");
    if (!b || b.tagName === "INPUT") return;
    const act = b.dataset.act;
    const tierId = b.dataset.tier ?? "";
    const tier = tpl.tiers.find((x) => x.id === tierId);
    if (act === "undo") undo();
    else if (act === "redo") redo();
    else if (act === "add-tier") commit(addTier(tpl, newId, 0));
    else if (act === "up") commit(moveTier(tpl, tierId, -1));
    else if (act === "down") commit(moveTier(tpl, tierId, 1));
    else if (act === "remove") commit(removeTier(tpl, tierId));
    else if (act === "more" && tier) commit(setCellCount(tpl, tierId, tier.cells.length + 1, newId));
    else if (act === "fewer" && tier) commit(setCellCount(tpl, tierId, tier.cells.length - 1, newId));
  };
  const onChangeField = (e: Event) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    if (el === nameIn) commit(setName(tpl, nameIn.value));
    else if (el === numSel) commit(setNumbering(tpl, numSel.value as Template["numbering"]));
    else if (el === quickIn) {
      const counts = parseShorthand(quickIn.value);
      if (!counts) {
        warn.textContent = t.quickBad;
        quickIn.value = shorthand(tpl);
        return;
      }
      commit(applyCounts(tpl, counts, newId));
    } else if ((el as HTMLElement).dataset.act === "count") {
      const v = Number(el.value);
      if (!Number.isFinite(v)) return render();
      commit(setCellCount(tpl, (el as HTMLElement).dataset.tier ?? "", v, newId));
      render(); // shows the clamped value when the typed one was out of range
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const inField = (e.target as Element).closest("input, textarea, select");
    if ((e.ctrlKey || e.metaKey) && !inField && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if ((e.ctrlKey || e.metaKey) && !inField && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
    } else if (e.key === "Enter" && inField && (e.target as HTMLElement).tagName === "INPUT") {
      (e.target as HTMLInputElement).blur(); // fires the change event
    }
  };
  host.addEventListener("click", onClick);
  host.addEventListener("change", onChangeField);
  host.addEventListener("keydown", onKeyDown);
  render();

  return {
    setTemplate(next) {
      tpl = next;
      undoStack = [];
      redoStack = [];
      render();
    },
    getTemplate: () => tpl,
    setUsage(u) {
      usage = u;
      render();
    },
    destroy() {
      host.removeEventListener("click", onClick);
      host.removeEventListener("change", onChangeField);
      host.removeEventListener("keydown", onKeyDown);
      host.replaceChildren();
      host.classList.remove("bc");
    },
  };
}
