// The Places tab: the bookcase list, the floor plan, the bookcase window with its cell menu, and arrange mode (moved out of main.ts unchanged).

import type { Api } from "./api";
import { cellLabel } from "./bookCards";
import { onCardAction } from "./bookDialog";
import { SORT_MODES, loadSorts, saveSort, sortUids, type SortMode } from "./cellSort";
import { h } from "./dom";
import { t } from "./i18n";
import { shelfIcon } from "./icons";
import type { setupMoveAll } from "./moveAll";
import { isPinned } from "./pin";
import type { setupPlaceList } from "./placeList";
import { groupByPlace, listBookcases, placeText, type PlaceGroup } from "./places";
import { drawPlanOverview } from "./planOverview";
import type { Hit } from "./search";
import { fail, toast } from "./toast";
import type { Book, BookCopy, Layout } from "./types";

/** The part of main.ts's `state` the Places view reads (main passes its own state object). */
export interface PlacesState {
  books: Book[];
  allCopies: BookCopy[];
  layout: Layout;
  query: string;
  format: string;
}

/** What main.ts hands over once `api` is ready (before the first render and before wire()). */
export interface PlacesViewDeps {
  state: PlacesState;
  api: Api;
  render: () => void;
  reload: () => Promise<void>;
}

let state: PlacesState;
let api: Api;
let render: () => void;
let reload: () => Promise<void>;

export function bindPlacesView(deps: PlacesViewDeps) {
  state = deps.state;
  api = deps.api;
  render = deps.render;
  reload = deps.reload;
}

/** wire() sets up the list window, the move-all window and the layout dialog and hands them over here. */
export function setOpenPlaceList(fn: ReturnType<typeof setupPlaceList>) {
  openPlaceList = fn;
}

export function setOpenMoveAll(fn: ReturnType<typeof setupMoveAll>) {
  openMoveAll = fn;
}

export function setOpenLayout(fn: (() => Promise<void>) | null) {
  openLayoutFn = fn;
}

/** The same value as `caseBox?.open` (render redraws an open bookcase window). */
export function isCaseBoxOpen(): boolean | undefined {
  return caseBox?.open;
}

/** Arrange mode (switched off by ARRANGE_ENABLED; wire's drag setup asks). */
export function isArranging(): boolean {
  return pvArrange;
}

// Places view: what the user opened or closed survives re-rendering (every keystroke in the search re-renders).
let openPlaceList: ReturnType<typeof setupPlaceList> = () => undefined;
const ARRANGE_ENABLED = false; // the arrange (drag and drop) button is switched off for now; the code stays
let pvArrange = false; // arrange mode: every cell is a drop target and the books can be dragged

/** Moves one copy to a cell (or off its place) and offers to undo it. */
export async function moveCopy(copyUid: string, target: { bookcaseUid: string; cellUid: string } | null) {
  const copy = state.allCopies.find((c) => c.uid === copyUid);
  if (!copy) return;
  if ((copy.bookcaseUid ?? null) === (target?.bookcaseUid ?? null) && (copy.cellUid ?? null) === (target?.cellUid ?? null)) return;
  const before = { bookcaseUid: copy.bookcaseUid, cellUid: copy.cellUid, note: copy.note };
  const title = state.books.find((b) => b.uid === copy.bookUid)?.title ?? "";
  try {
    await api.updateCopy(copyUid, { bookcaseUid: target?.bookcaseUid ?? null, cellUid: target?.cellUid ?? null, note: copy.note });
    await reload();
    toast(t(target ? "pv.moved" : "pv.cleared", { title }), {
      label: t("action.undo"),
      run: () => void api.updateCopy(copyUid, before).then(reload).catch(fail),
    });
  } catch (err) {
    fail(err);
  }
}
const PV_CASE_OPEN_MAX = 20; // a bookcase with more books than this starts closed (unless a search is active)
const PV_CELL_MAX = 8; // books shown in one cell before "N more" (which opens the list window)
const PV_UNPLACED_MAX = 30;
const pvToggled = new Map<string, boolean>();

function pvDetails(key: string, defaultOpen: boolean, className: string, summary: HTMLElement): HTMLDetailsElement {
  const open = pvArrange || (pvToggled.get(key) ?? defaultOpen); // arranging: everything open, so every cell can take a drop
  const el = h("details", { class: className, "data-pv": key }, summary);
  el.open = open;
  el.addEventListener("toggle", () => {
    if (!pvArrange) pvToggled.set(key, el.open);
    if (el.open) clampCells(el); // cells inside a closed <details> cannot be measured until it opens
  });
  return el;
}

const PV_CELL_ROWS = 2; // a cell shows at most this many lines of books; the rest is behind "N more"

/** Hides the books of a cell that do not fit in `PV_CELL_ROWS` lines and says how many are left ("N more"). */
function clampCell(cell: HTMLElement) {
  const books = [...cell.querySelectorAll<HTMLElement>(":scope > .pv-book")];
  const more = cell.querySelector<HTMLElement>(":scope > .pv-more");
  const total = Number(cell.dataset.total ?? books.length);
  if (!more || !books.length) return;
  books.forEach((b) => b.classList.remove("pv-clip"));
  more.classList.add("pv-clip");
  if (!cell.getClientRects().length) return; // not on screen (inside a closed <details>)
  let shown = books.length;
  const showMore = () => {
    more.textContent = t("places.more", { n: total - shown });
    more.classList.remove("pv-clip");
  };
  if (total > shown) showMore();
  const rows = () => {
    const mids = [...cell.children].filter((c) => !c.classList.contains("pv-clip")).map((c) => (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight / 2).sort((a, b) => a - b);
    return mids.reduce((n, m, i) => (i === 0 || m - mids[i - 1] > 8 ? n + 1 : n), 0);
  };
  while (shown > 0 && rows() > PV_CELL_ROWS) {
    shown--;
    books[shown].classList.add("pv-clip");
    showMore();
  }
}

export function clampCells(root: ParentNode) {
  if (pvArrange) return; // arranging needs every book on screen to be dragged
  root.querySelectorAll<HTMLElement>(".pv-cell[data-total]").forEach(clampCell);
}

let lastHits: Hit[] = [];
let caseBoxUid: string | null = null;
let pvPlanFloor = "";

/** The tiers and cells of one bookcase, each cell with its books ("N more" opens the list window). */
function renderCaseTiers(g: PlaceGroup, bookButton: (uid: string, bookcaseUid?: string | null, cellUid?: string | null) => HTMLElement): HTMLElement[] {
  return g.tiers.map((tr) => {
    const row = h("div", { class: "pv-tier" }, h("strong", {}, t("places.tier", { tier: tr.tier })));
    for (const c of tr.cells) {
      const open = { "data-act": "pv-cell", "data-case": g.uid, "data-cell": c.id };
      const cell = h("div", { class: "pv-cell", "data-drop": "cell", "data-case": g.uid, "data-cell": c.id, "data-total": String(c.bookUids.length) }, h("button", { type: "button", class: "pv-no linklike", ...open, title: t("pvList.open") }, t("places.cell", { cell: c.cell })));
      c.bookUids.slice(0, PV_CELL_MAX).forEach((u) => cell.append(bookButton(u, g.uid, c.id)));
      if (c.bookUids.length) cell.append(h("button", { type: "button", class: `pv-more small${c.bookUids.length > PV_CELL_MAX ? "" : " pv-clip"}`, ...open }, t("places.more", { n: c.bookUids.length - PV_CELL_MAX })));
      row.append(cell);
    }
    return row;
  });
}

/** The Places view: the books of the current search, standing where they are (floor, bookcase, tier, cell). */
const CB_BOOKS_SHOWN = 6; // a cell block in the bookcase window shows this many books; "show more" opens the rest of that cell
const cbExpanded = new Set<string>(); // cells (by id) opened with "show more" in the bookcase window
let cbMenu: { cell: string; sub: "main" | "sort" } | null = null; // the cell whose small menu (open / sort / move all) is showing
let cbSorts = loadSorts(); // sort mode per cell, remembered
let openMoveAll: ReturnType<typeof setupMoveAll> = () => undefined;

/** A message inside the bookcase window (a banner would sit behind it), with an optional undo. */
function cbSay(text: string, undo?: () => void) {
  const el = caseBox?.querySelector<HTMLElement>("#cb-msg");
  if (!el) return;
  el.replaceChildren(text);
  if (undo) {
    const b = h("button", { type: "button", class: "linklike" }, t("action.undo"));
    b.addEventListener("click", () => {
      el.replaceChildren();
      undo();
    });
    el.append(" ", b);
  }
}

/** Moves every copy of one cell to another cell (what "move all" in the cell menu does) and offers to undo it. */
export async function moveAllFrom(from: { bookcaseUid: string; cellUid: string }, to: { bookcaseUid: string; cellUid: string }) {
  const moving = state.allCopies.filter((c) => c.bookcaseUid === from.bookcaseUid && c.cellUid === from.cellUid);
  try {
    for (const c of moving) await api.updateCopy(c.uid, { bookcaseUid: to.bookcaseUid, cellUid: to.cellUid, note: c.note });
    await reload();
    cbSay(t("moveAll.done", { n: moving.length }), () => {
      void (async () => {
        for (const c of moving) await api.updateCopy(c.uid, { bookcaseUid: c.bookcaseUid, cellUid: c.cellUid, note: c.note });
        await reload();
        cbSay(t("moveAll.undone", { n: moving.length }));
      })().catch(fail);
    });
  } catch (err) {
    fail(err);
    throw err;
  }
}

/** One bookcase as a piece of furniture: tiers stacked, each tier a row of cell blocks, the books standing inside their cell. */
function renderCaseBlocks(g: PlaceGroup, bookButton: (uid: string, bookcaseUid?: string | null, cellUid?: string | null) => HTMLElement): HTMLElement {
  const frame = h("div", { class: "cb-case" });
  const keys = new Map(state.books.map((b) => [b.uid, { title: b.title, author: b.author }] as const));
  for (const tr of g.tiers) {
    const row = h("div", { class: "cb-tier" }, h("span", { class: "cb-tierno", title: t("places.tier", { tier: tr.tier }) }, String(tr.tier)));
    row.style.gridTemplateColumns = `1.6rem repeat(${tr.cells.length}, minmax(0, 1fr))`; // a property, not an attribute: stays within the page's CSP`
    for (const c of tr.cells) {
      // A tap on the block (not on a book) opens the same list as "N more"; a tap on a book opens the book.
      const cell = h("div", { class: "cb-cell", role: "button", tabindex: "0", "data-act": "cb-menu", "data-case": g.uid, "data-cell": c.id, "data-drop": "cell", title: t("cb.menu.hint") }, h("span", { class: "cb-no" }, t("places.cell", { cell: c.cell })));
      if (cbMenu?.cell === c.id) cell.append(renderCellMenu(g.uid, c.id, cbSorts[c.id] ?? "added"));
      const open = cbExpanded.has(c.id);
      const mode = cbSorts[c.id] ?? "added";
      const ordered = mode === "added" ? c.bookUids : sortUids(c.bookUids, keys, mode);
      const shown = open ? ordered : ordered.slice(0, CB_BOOKS_SHOWN);
      for (const u of shown) {
        const b = bookButton(u, g.uid, c.id);
        b.classList.replace("pv-book", "cb-book");
        b.replaceChildren(h("span", { class: "cb-title" }, b.textContent ?? "")); // the title clamps inside the button
        cell.append(b);
      }
      if (c.bookUids.length > CB_BOOKS_SHOWN) {
        const label = open ? t("places.less") : t("cb.more", { n: c.bookUids.length - CB_BOOKS_SHOWN });
        cell.append(h("button", { type: "button", class: "linklike cb-more", "data-act": "cb-expand", "data-cell": c.id }, label));
      }
      row.append(cell);
    }
    frame.append(row);
  }
  return frame;
}

/** The small menu on a tapped cell: open the list, sort, or move all of its books. */
function renderCellMenu(caseUid: string, cellId: string, mode: SortMode): HTMLElement {
  const menu = h("div", { class: "cb-menu" });
  const btn = (label: string, attrs: Record<string, string>, pressed?: boolean) => {
    const b = h("button", { type: "button", class: "small", ...attrs }, label);
    if (pressed !== undefined) b.setAttribute("aria-pressed", String(pressed));
    return b;
  };
  const data = { "data-case": caseUid, "data-cell": cellId };
  if (cbMenu?.sub === "sort") {
    for (const m of SORT_MODES) menu.append(btn(t(`sort.${m}`), { "data-act": "cb-sort", "data-mode": m, ...data }, m === mode));
  } else {
    const empty = !state.allCopies.some((c) => c.bookcaseUid === caseUid && c.cellUid === cellId);
    menu.append(btn(t("cb.menu.open"), { "data-act": "cb-open", ...data }));
    menu.append(btn(t("cb.menu.sort"), { "data-act": "cb-sortmenu", ...data }));
    const mv = btn(t("cb.menu.moveAll"), { "data-act": "cb-moveall", ...data });
    mv.disabled = empty;
    menu.append(mv);
  }
  return menu;
}

let caseBox: HTMLDialogElement | null = null;
let openLayoutFn: (() => Promise<void>) | null = null;

/** The window of one bookcase: its tiers and cells with the books in them (for the current search). */
export function drawCaseBox() {
  if (!caseBox || !caseBoxUid) return;
  const g = groupByPlace(state.layout, state.allCopies, new Set(lastHits.map((x) => x.book.uid)), { includeEmpty: true }).groups.find((x) => x.uid === caseBoxUid);
  if (!g) {
    caseBox.close();
    return;
  }
  const count = g.tiers.reduce((n, tr) => n + tr.cells.reduce((m, c) => m + c.bookUids.length, 0), 0);
  caseBox.querySelector("#cb-title")!.textContent = `${g.floorName} · ${g.bookcase} (${count})`;
  const body = caseBox.querySelector<HTMLElement>("#cb-body")!;
  body.replaceChildren(renderCaseBlocks(g, makeBookButton(lastHits)));
}

export function openCaseBox(uid: string) {
  if (!caseBox) {
    caseBox = document.createElement("dialog");
    caseBox.id = "casebox-dialog";
    caseBox.innerHTML = `<div class="dialog-body"><h2 id="cb-title"></h2><p id="cb-msg" class="hint ok" role="status"></p><div id="cb-body"></div></div><div class="dialog-actions"><button type="button" id="cb-close"></button></div>`;
    document.body.append(caseBox);
    caseBox.querySelector("#cb-close")!.addEventListener("click", () => caseBox!.close());
    caseBox.querySelector("#cb-body")!.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
      if (btn) handlePvAction(btn);
    });
  }
  caseBox.querySelector("#cb-close")!.textContent = t("action.close");
  cbExpanded.clear(); // every opening starts folded
  cbMenu = null;
  cbSorts = loadSorts();
  caseBox.querySelector("#cb-msg")!.textContent = "";
  caseBoxUid = uid;
  caseBox.showModal();
  drawCaseBox(); // after showModal: the cells can only be measured once the window is on screen
}

/** Taps in the Places view (the list, the plan, the bookcase window). Returns false when the button is not one of them. */
export function handlePvAction(btn: HTMLElement): boolean {
  const act = btn.dataset.act;
  if (act === "pv-arrange") {
    pvArrange = !pvArrange;
    caseBox?.close();
    render();
  } else if (act === "pv-layout") {
    void openLayoutFn?.().catch((err) => fail(err));
  } else if (act === "cb-expand") {
    const id = btn.dataset.cell!;
    if (!cbExpanded.delete(id)) cbExpanded.add(id);
    drawCaseBox();
  } else if (act === "cb-menu") {
    const id = btn.dataset.cell!;
    cbMenu = cbMenu?.cell === id ? null : { cell: id, sub: "main" };
    drawCaseBox();
  } else if (act === "cb-sortmenu") {
    cbMenu = { cell: btn.dataset.cell!, sub: "sort" };
    drawCaseBox();
  } else if (act === "cb-sort") {
    const id = btn.dataset.cell!;
    const mode = btn.dataset.mode as SortMode;
    cbSorts = { ...cbSorts };
    if (mode === "added") delete cbSorts[id];
    else cbSorts[id] = mode;
    saveSort(id, mode);
    cbMenu = { cell: id, sub: "main" };
    drawCaseBox();
  } else if (act === "cb-moveall") {
    const { case: bookcaseUid, cell: cellUid } = btn.dataset;
    const count = state.allCopies.filter((c) => c.bookcaseUid === bookcaseUid && c.cellUid === cellUid).length;
    if (count) openMoveAll({ from: { bookcaseUid: bookcaseUid!, cellUid: cellUid! }, fromText: placeText(state.layout, bookcaseUid!, cellUid!, cellLabel) ?? "", count });
  } else if (act === "pv-case") {
    openCaseBox(btn.dataset.case!);
  } else if (act === "pv-planfloor") {
    pvPlanFloor = btn.dataset.floor ?? "";
    render();
  } else if (act === "pv-editall") {
    openPlaceList({
      title: t("pvList.all"),
      source: () => state.allCopies,
      canClear: true,
      filters: true,
      initialFormat: state.format, // starts on the format chosen above; the window's own filter can widen it
    });
  } else if (act === "pv-cell" || act === "cb-open") {
    const { case: bookcaseUid, cell: cellUid } = btn.dataset;
    openPlaceList({
      title: placeText(state.layout, bookcaseUid!, cellUid!, cellLabel) ?? "",
      source: () => state.allCopies.filter((c) => c.bookcaseUid === bookcaseUid && c.cellUid === cellUid && inCurrentView(c)),
      canClear: true,
      note: scopeNote(),
    });
  } else if (act === "pv-unplaced") {
    openPlaceList({ title: t("places.unplaced"), source: () => state.allCopies.filter((c) => !c.cellUid && inCurrentView(c)), canClear: false, note: scopeNote() });
  } else if (act === "where") {
    void onCardAction("where", Number(btn.dataset.id));
  } else return false;
  return true;
}

/** True for copies of books the Places tab currently shows (the format buttons and the search box apply to the lists it opens). */
function inCurrentView(copy: BookCopy): boolean {
  return lastHits.some((x) => x.book.uid === copy.bookUid);
}

/** A line telling that a list is limited by the format / search in effect; empty when nothing is filtered. */
function scopeNote(): string {
  const parts = [state.format ? t(`format.${state.format}`) : "", state.query.trim() ? `“${state.query.trim()}”` : ""].filter(Boolean);
  return parts.length ? t("pvList.scoped", { filter: parts.join(" + ") }) : "";
}

/** The read-only floor plan above the list: bookcases with their book counts; a tap opens the bookcase. */
function renderPlanBlock(counts: (readonly [string, number])[]): HTMLElement | null {
  const floors = state.layout.floors.filter((f) => f.items.length);
  if (!floors.length) return null;
  const floor = floors.find((f) => f.id === pvPlanFloor) ?? floors[0];
  const openable = new Set(listBookcases(state.layout).map((b) => b.uid));
  const box = pvDetails("plan", true, "pv-floor pv-plan", h("summary", {}, t("pv.plan")));
  if (floors.length > 1) {
    const tabs = h("div", { class: "po-tabs" });
    for (const f of floors) tabs.append(h("button", { type: "button", class: "small", "data-act": "pv-planfloor", "data-floor": f.id, "aria-pressed": String(f.id === floor.id) }, f.name));
    box.append(tabs);
  }
  const svg = drawPlanOverview(floor, new Map(counts), openable);
  svg.querySelectorAll<SVGElement>("[data-case]").forEach((g) => g.setAttribute("data-act", "pv-case"));
  box.append(svg);
  return box;
}

function makeBookButton(hits: Hit[]) {
  const byUid = new Map(hits.map((x) => [x.book.uid, x.book]));
  return (uid: string, bookcaseUid: string | null = null, cellUid: string | null = null) => {
    const b = byUid.get(uid)!;
    const attrs: Record<string, string> = { type: "button", class: "pv-book", "data-act": "where", "data-id": String(b.id), title: b.author };
    if (pvArrange) {
      const copy = state.allCopies.find((c) => c.bookUid === uid && (c.bookcaseUid ?? null) === bookcaseUid && (c.cellUid ?? null) === cellUid);
      if (copy) attrs["data-copy"] = copy.uid;
    }
    if (isPinned(b)) attrs.class += " pinned"; // pinned books stand out in the bookcase views
    return h("button", attrs, b.title);
  };
}

export function renderPlacesView(hits: Hit[]): HTMLElement {
  lastHits = hits;
  const byUid = new Map(hits.map((x) => [x.book.uid, x.book]));
  const { groups, unplaced } = groupByPlace(state.layout, state.allCopies, new Set(byUid.keys()), { includeEmpty: pvArrange });
  const searching = !!state.query.trim() && !pvArrange; // arranging needs every bookcase, also those without a hit
  const bookButton = makeBookButton(hits);
  const countOf = (g: (typeof groups)[number]) => g.tiers.reduce((n, tr) => n + tr.cells.reduce((m, c) => m + c.bookUids.length, 0), 0);
  const withCount = (label: string, n: number) => h("summary", {}, label, h("span", { class: "count" }, ` ${n}`));

  const root = h("div", { class: `pv${pvArrange ? " pv-arrange" : ""}` });
  const arrangeBtn = h("button", { type: "button", class: "small", "data-act": "pv-arrange", "aria-pressed": String(pvArrange) }, t("pv.arrange"));
  const editAllBtn = h("button", { type: "button", class: "small", "data-act": "pv-editall" }, t("pv.editAll"));
  const layoutBtn = h("button", { type: "button", class: groups.length ? "small" : "primary", "data-act": "pv-layout" }, groups.length ? t("layout.edit") : t("layout.open"));
  if (groups.length) {
    root.append(
      h("div", { class: "pv-bar" }, layoutBtn, editAllBtn, ARRANGE_ENABLED ? arrangeBtn : null, pvArrange ? h("span", { class: "hint" }, t("pv.arrangeHint")) : null),
    );
  } else {
    // the same empty-state block as #empty in index.html
    root.append(
      h("div", { class: "empty" },
        h("div", { class: "empty-icon" }, shelfIcon()),
        h("h2", {}, t("empty.places.title")),
        h("p", {}, t("layout.emptyHint")),
        h("div", { class: "empty-actions" }, layoutBtn),
      ),
    );
  }
  const plan = renderPlanBlock(groups.map((g) => [g.uid, countOf(g)] as const));
  if (plan) root.append(plan);
  const floors = new Map<string, typeof groups>();
  for (const g of groups) floors.set(g.floorId, [...(floors.get(g.floorId) ?? []), g]);
  for (const [floorId, cases] of floors) {
    const total = cases.reduce((n, g) => n + countOf(g), 0);
    if (!total && searching) continue; // while searching, show only floors and bookcases that hold a hit
    const floorBox = pvDetails(`floor:${floorId}`, true, "pv-floor", withCount(cases[0].floorName, total));
    for (const g of cases) {
      const count = countOf(g);
      if (!count && searching) continue;
      const box = pvDetails(`case:${g.uid}`, searching || count <= PV_CASE_OPEN_MAX, "pv-case", withCount(g.bookcase, count));
      if (!count) box.append(h("p", { class: "hint" }, t("places.empty")));
      box.append(...renderCaseTiers(g, bookButton));
      floorBox.append(box);
    }
    root.append(floorBox);
  }
  if (unplaced.length || pvArrange) {
    const box = pvDetails("unplaced", true, "pv-floor", withCount(t("places.unplaced"), unplaced.length));
    const row = h("div", { class: "pv-cell", "data-drop": "none" });
    unplaced.slice(0, PV_UNPLACED_MAX).forEach((u) => row.append(bookButton(u)));
    // The button is the last item of the row, so it gets the same gap as the books around it (it used to touch the row above).
    if (unplaced.length) row.append(h("button", { type: "button", class: "pv-more small", "data-act": "pv-unplaced" }, unplaced.length > PV_UNPLACED_MAX ? t("places.showMore", { n: unplaced.length - PV_UNPLACED_MAX }) : t("pvList.open")));
    box.append(row);
    root.append(box);
  }
  return root;
}
