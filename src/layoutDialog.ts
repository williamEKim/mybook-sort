import { minusIcon, plusIcon } from "./icons";
import { createBookcaseEditor, type BookcaseEditor } from "./bookcase/editor";
import { makeTemplate } from "./bookcase/model";
import { createFloorPlanEditor, type FloorPlanEditor } from "./floorplan/editor";
import { clearTemplate, countByTemplate } from "./floorplan/geometry";
import { DEFAULT_COLS, DEFAULT_ROWS } from "./floorplan/types";
import "./floorplan/floorplan.css";
import "./bookcase/bookcase.css";
import { BOOKCASE_KO, FLOORPLAN_KO } from "./layoutStrings";
import { preferredFloor, rememberFloor } from "./lastFloor";
import { usageByCell } from "./places";
import type { BookCopy, Layout } from "./types";

// "Library layout" dialog: edits a working copy of the layout (floors with bookcases, bookcase types) and
// writes it with one save. Cancel discards the working copy.

export interface LayoutDialogDeps {
  getLayout(): Promise<Layout>;
  /** Resolves to how many copies lost their place. */
  saveLayout(layout: Layout): Promise<number>;
  listCopies(): Promise<BookCopy[]>;
  t(key: string, vars?: Record<string, string | number>): string;
  korean(): boolean;
  confirm(message: string, okLabel: string): Promise<boolean>;
  onSaved(cleared: number): void | Promise<void>;
  /** Shows a short message above the dialog (the app toast). */
  notify(message: string): void;
}

/** The message after a save; `cleared` copies lost their place. */
export function layoutSavedMessage(t: LayoutDialogDeps["t"], cleared: number): string {
  return joinMessage(t("layout.saved"), cleared ? t("settings.backup.cleared", { cleared }) : "");
}

/** The non-empty parts, trimmed, joined with one space. */
export function joinMessage(...parts: string[]): string {
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" ");
}

const uuid = () => globalThis.crypto?.randomUUID?.() ?? `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function setupLayoutDialog(deps: LayoutDialogDeps): () => Promise<void> {
  const { t } = deps;
  const dlg = document.createElement("dialog");
  dlg.id = "layout-dialog";
  dlg.innerHTML = `
    <div class="dialog-body">
      <h2></h2>
      <div class="ly-tabs segmented" role="tablist">
        <button type="button" class="seg" data-tab="floors" role="tab"></button>
        <button type="button" class="seg" data-tab="types" role="tab"></button>
      </div>
      <p class="hint" id="ly-hint"></p>
      <section id="ly-floors">
        <nav class="ly-row" id="ly-floor-tabs"></nav>
        <div id="ly-floor-editor"></div>
      </section>
      <section id="ly-types" hidden>
        <div class="ly-row">
          <select id="ly-type-select" aria-label=""></select>
          <button type="button" class="small" id="ly-type-add"></button>
          <button type="button" class="small danger" id="ly-type-del"></button>
        </div>
        <div id="ly-type-editor"></div>
      </section>
      <p id="ly-msg" role="status" class="hint"></p>
    </div>
    <div class="dialog-actions">
      <button type="button" id="ly-cancel"></button>
      <button type="button" class="primary" id="ly-save"></button>
    </div>`;
  document.body.append(dlg);
  const q = <E extends HTMLElement>(sel: string) => dlg.querySelector(sel) as E;

  let work: Layout = { templates: [], floors: [] };
  let original = "";
  let copies: BookCopy[] = [];
  let tab: "floors" | "types" = "floors";
  let activeFloor = 0;
  let activeType = 0;
  let fp: FloorPlanEditor | null = null;
  let bc: BookcaseEditor | null = null;

  const dirty = () => JSON.stringify(work) !== original;
  const refs = () => work.templates.map((x) => ({ id: x.id, name: x.name }));

  function label() {
    q("h2").textContent = t("layout.title");
    q("#ly-hint").textContent = t("layout.hint");
    q('[data-tab="floors"]').textContent = t("layout.floors");
    q('[data-tab="types"]').textContent = t("layout.types");
    q("#ly-type-add").textContent = t("layout.type.add");
    q("#ly-type-del").textContent = t("layout.type.remove");
    q("#ly-type-select").setAttribute("aria-label", t("layout.types"));
    q("#ly-cancel").textContent = t("action.close");
    q("#ly-save").textContent = t("action.save");
  }

  function renderFloorTabs() {
    const nav = q("#ly-floor-tabs");
    nav.replaceChildren();
    const mk = (label: string | SVGSVGElement, cls: string, attrs: Record<string, string>, aria?: string, pressed?: boolean) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.append(label);
      if (aria) b.setAttribute("aria-label", aria);
      if (pressed !== undefined) b.setAttribute("aria-pressed", String(pressed));
      for (const [k, v] of Object.entries(attrs)) b.dataset[k] = v;
      nav.append(b);
    };
    work.floors.forEach((f, i) => mk(f.name || `#${i + 1}`, "small", { floor: String(i) }, undefined, i === activeFloor));
    mk(plusIcon(), "small", { act: "add" }, t("layout.floor.add"));
    if (work.floors.length) mk(minusIcon(), "small danger", { act: "del" }, t("layout.floor.remove"));
  }

  function mountFloor() {
    fp?.destroy();
    fp = null;
    const host = q("#ly-floor-editor");
    host.replaceChildren();
    const floor = work.floors[activeFloor];
    if (!floor) {
      host.textContent = t("layout.floor.none");
      return;
    }
    fp = createFloorPlanEditor(host, {
      floor,
      templates: refs(),
      strings: deps.korean() ? FLOORPLAN_KO : undefined,
      onChange: (f) => {
        work.floors[activeFloor] = f;
        const tabBtn = q(`[data-floor="${activeFloor}"]`);
        if (tabBtn) tabBtn.textContent = f.name || `#${activeFloor + 1}`;
      },
    });
  }

  function renderTypeSelect() {
    const sel = q<HTMLSelectElement>("#ly-type-select");
    sel.replaceChildren();
    work.templates.forEach((x, i) => {
      const o = document.createElement("option");
      o.value = String(i);
      o.textContent = x.name || `#${i + 1}`;
      sel.append(o);
    });
    activeType = Math.min(activeType, Math.max(0, work.templates.length - 1));
    sel.value = String(activeType);
    q("#ly-type-del").toggleAttribute("disabled", !work.templates.length);
  }

  function mountType() {
    bc?.destroy();
    bc = null;
    const host = q("#ly-type-editor");
    host.replaceChildren();
    const tpl = work.templates[activeType];
    if (!tpl) {
      host.textContent = t("layout.type.none");
      return;
    }
    bc = createBookcaseEditor(host, {
      template: tpl,
      usage: usageByCell(copies),
      strings: deps.korean() ? BOOKCASE_KO : undefined,
      onChange: (next) => {
        work.templates[activeType] = next;
        const opt = q<HTMLSelectElement>("#ly-type-select").options[activeType];
        if (opt) opt.textContent = next.name || `#${activeType + 1}`;
      },
    });
  }

  function showTab(next: "floors" | "types") {
    tab = next;
    q("#ly-floors").hidden = tab !== "floors";
    q("#ly-types").hidden = tab !== "types";
    dlg.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
      b.setAttribute("aria-selected", String(b.dataset.tab === tab));
    });
    if (tab === "floors") {
      renderFloorTabs();
      mountFloor();
    } else {
      renderTypeSelect();
      mountType();
    }
  }

  dlg.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab as "floors" | "types")));

  q("#ly-floor-tabs").addEventListener("click", async (e) => {
    const b = (e.target as Element).closest<HTMLElement>("button");
    if (!b) return;
    if (b.dataset.floor) {
      activeFloor = Number(b.dataset.floor);
      rememberFloor(work.floors[activeFloor]?.id ?? "");
    } else if (b.dataset.act === "add") {
      work.floors.push({ id: uuid(), name: `${work.floors.length + 1}F`, cols: DEFAULT_COLS, rows: DEFAULT_ROWS, items: [] });
      activeFloor = work.floors.length - 1;
    } else if (b.dataset.act === "del") {
      const floor = work.floors[activeFloor];
      const ids = new Set(floor.items.map((i) => i.id));
      const placed = copies.filter((c) => c.bookcaseUid && ids.has(c.bookcaseUid)).length;
      if (placed && !(await deps.confirm(t("layout.floor.confirmRemove", { name: floor.name, n: placed }), t("action.delete")))) return;
      work.floors.splice(activeFloor, 1);
      activeFloor = Math.max(0, activeFloor - 1);
    } else return;
    renderFloorTabs();
    mountFloor();
  });

  q("#ly-type-select").addEventListener("change", (e) => {
    activeType = Number((e.target as HTMLSelectElement).value);
    mountType();
  });
  q("#ly-type-add").addEventListener("click", () => {
    work.templates.push(makeTemplate(uuid(), t("layout.type.defaultName", { n: work.templates.length + 1 }), [3, 2, 3], uuid));
    activeType = work.templates.length - 1;
    renderTypeSelect();
    mountType();
  });
  q("#ly-type-del").addEventListener("click", async () => {
    const tpl = work.templates[activeType];
    if (!tpl) return;
    const items = countByTemplate(work.floors)[tpl.id] ?? 0;
    const ids = new Set(tpl.tiers.flatMap((x) => x.cells.map((c) => c.id)));
    const placed = copies.filter((c) => c.cellUid && ids.has(c.cellUid)).length;
    if ((items || placed) && !(await deps.confirm(t("layout.type.confirmRemove", { name: tpl.name, items, n: placed }), t("action.delete")))) return;
    work.templates.splice(activeType, 1);
    work.floors = work.floors.map((f) => clearTemplate(f, tpl.id));
    renderTypeSelect();
    mountType();
  });

  async function close(): Promise<boolean> {
    if (dirty() && !(await deps.confirm(t("layout.discard"), t("layout.discardOk")))) return false;
    dlg.close();
    return true;
  }
  const msg = q("#ly-msg");
  // Editing again makes the "saved" message stale.
  dlg.addEventListener("pointerdown", (e) => {
    if (!(e.target as Element).closest("#ly-save")) msg.textContent = "";
  });
  q("#ly-cancel").addEventListener("click", () => void close());
  dlg.addEventListener("cancel", (e) => {
    e.preventDefault();
    void close();
  });
  q("#ly-save").addEventListener("click", async () => {
    try {
      const cleared = await deps.saveLayout(work);
      original = JSON.stringify(work);
      copies = await deps.listCopies(); // places may have been cleared by the removal of a bookcase
      await deps.onSaved(cleared);
      // Stay in the editor on the same floor / type. The toast, not #ly-msg: that line can be scrolled out of view.
      msg.textContent = "";
      deps.notify(layoutSavedMessage(t, cleared));
    } catch (err) {
      q("#ly-msg").textContent = t("toast.error", { error: err instanceof Error ? err.message : String(err) });
    }
  });

  return async () => {
    const [layout, cps] = await Promise.all([deps.getLayout(), deps.listCopies()]);
    work = structuredClone(layout);
    original = JSON.stringify(work);
    copies = cps;
    activeFloor = Math.max(0, work.floors.findIndex((f) => f.id === preferredFloor(work.floors.map((x) => x.id))));
    activeType = 0;
    q("#ly-msg").textContent = "";
    label();
    showTab(work.floors.length || !work.templates.length ? "floors" : tab);
    dlg.showModal();
  };
}
