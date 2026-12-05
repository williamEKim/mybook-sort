import { alertIcon, bookIcon, checkIcon, closeIcon, docIcon, importIcon, moreIcon, pinIcon, placeIcon, plusIcon, searchIcon, shelfIcon, tabletIcon, trashIcon } from "./icons";
import { emptyKind } from "./emptyState";
import { rowTags, snippetField } from "./rowView";
import { bookViewFields } from "./bookView";
import { createMenuGroup, placeMenu, type MenuView } from "./rowMenu";
import { loadViewMode, saveViewMode } from "./viewMode";
import { coverTone } from "./cover";
import { coverIcon } from "./coverIcon";
import COVER_SPRITE from "../assets/cover-icons.svg?raw";
import SAMPLE_CSV from "./sample/sample-books.csv?raw";
import { copyText, makeCopyBox, setupCopyMenu } from "./copyMenu";
import "./styles.css";
import "./appearance";
import { enhanceAllSelects } from "./select";
import { installInputMode } from "./inputMode";
import { api as apiPromise, inTauri, type Api } from "./api";
import {
  applyStaticTranslations,
  currentLanguage,
  getLanguagePreference,
  languages,
  setLanguagePreference,
  t,
} from "./i18n";
import {
  MODES,
  TEXT_SIZES,
  getModePreference,
  getPalette,
  getTextSize,
  setModePreference,
  setPalette,
  setTextSize,
  type ModePref,
  type TextSize,
} from "./appearance";
import { PALETTES } from "./palettes";
import { parseQuery, placeDisplaySnippet, search, snippet, type Hit, type Range } from "./search";
import type { BackupMode, BackupPreview, Book, BookCopy, BookInput, ImportMode, ImportPreview, Layout, Settings } from "./types";
import { cellOptions, firstCopyByBook, groupByPlace, listBookcases, placeSearchText, placeText, type PlaceGroup } from "./places";
import { setupLayoutDialog } from "./layoutDialog";
import { pickToastHost } from "./toastHost";
import { setupPlaceList } from "./placeList";
import { drawPlanOverview } from "./planOverview";
import { preferredFloor, rememberFloor } from "./lastFloor";
import { installHistoryBack, installNativeBack } from "./backNav";
import { SORT_MODES, loadSorts, saveSort, sortUids, type SortMode } from "./cellSort";
import { setupMoveAll } from "./moveAll";
import { isHiddenTag, isPinned, withPin } from "./pin";
import { applyLocTags, isLocTag, layoutForPrompt, locCases, type LocResult } from "./locTag";
import { buildPrompt } from "./llmPrompt";
import { createCopyEditor, type CopyEditor } from "./copyEditor";
import { setupWhere } from "./whereDialog";
import { setupTutorial } from "./tutorialDialog";
import { shouldAutoShowTutorial } from "./tutorial";
import { setupDrag } from "./pvDrag";
import { checkForUpdate, type PendingUpdate } from "./updater";
import { registerServiceWorker, currentInstallEnv, needsInstallHint, requestPersistentStorage } from "./pwa";
import { backupStatus, getLastBackup, getSnoozeUntil, markBackedUp, snoozeBackupNudge } from "./backup";
import { backgroundCheck, dismissRelease, fetchLatestRelease, getNotifyUpdates, isNewer, RELEASES_URL, setNotifyUpdates, type LatestRelease } from "./releaseCheck";

const PAGE_SIZE = 150;

type View = "library" | "places" | "trash";
const state = {
  books: [] as Book[],
  trashed: [] as Book[],
  view: "library" as View,
  query: "",
  format: "",
  sort: "relevance",
  limit: PAGE_SIZE,
  /** List or grid for the Library and Trash (the Places tab has its own view). */
  viewMode: loadViewMode(),
  settings: null as Settings | null,
  /** Multi-select mode: `selected` holds ids, and is always limited to what the search currently shows. */
  selecting: false,
  selected: new Set<number>(),
  /** Where things are: the layout, and each book's first copy by book uid. */
  layout: { templates: [], floors: [] } as Layout,
  copies: new Map<string, BookCopy>(),
  /** Every copy, for the Places view and `loc:` search. */
  allCopies: [] as BookCopy[],
  copiesByBook: new Map<string, BookCopy[]>(),
  /** Librarian mode: several copies per book, each with its own place. */
  librarian: false,
};

let api: Api;

// ---------------------------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------------------------

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
}

type Child = Node | string | null | undefined;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of children) if (c != null) el.append(c);
  return el;
}

function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/** Writes `text` into `el`, wrapping highlight ranges in <mark>. Uses text nodes only (no innerHTML). */
function setHighlighted(el: HTMLElement, text: string, ranges: Range[] = []): HTMLElement {
  el.textContent = "";
  let pos = 0;
  for (const [s, e] of mergeRanges(ranges)) {
    if (s > pos) el.append(text.slice(pos, s));
    el.append(h("mark", {}, text.slice(s, e)));
    pos = e;
  }
  if (pos < text.length) el.append(text.slice(pos));
  return el;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// ---------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------

async function reload() {
  [state.books, state.trashed] = await Promise.all([api.listBooks(false), api.listBooks(true)]);
  try {
    const [layout, copies] = await Promise.all([api.getLayout(), api.listCopies()]);
    state.layout = layout;
    state.copies = firstCopyByBook(copies);
    state.allCopies = copies;
    state.copiesByBook = new Map();
    for (const c of copies) state.copiesByBook.set(c.bookUid, [...(state.copiesByBook.get(c.bookUid) ?? []), c]);
    state.librarian = await api.getLibrarianMode();
    $<HTMLInputElement>("s-librarian").checked = state.librarian;
  } catch {
    /* places are optional: the list still works without them */
  }
  if (await sweepLocTags()) return reload(); // books were placed or tidied: load the new state once more
  render();
  updateBackupBanner();
}

/** Books carrying a `#loc:` place tag (see locTag.ts); set while an import is running to report what happened to them. */
let locReport: LocResult | null = null;
let sweepingLoc = false;

/** Applies pending `#loc:` tags to the layout. True when something changed, so the caller reloads. */
async function sweepLocTags(): Promise<boolean> {
  if (sweepingLoc || !state.books.some((b) => b.tags.some(isLocTag))) return false;
  sweepingLoc = true;
  try {
    const r = await applyLocTags({ books: state.books, copies: state.allCopies, layout: state.layout, updateCopy: (uid, input) => api.updateCopy(uid, input), updateBook: (id, input) => api.updateBook(id, input) });
    if (locReport) {
      locReport.placed += r.placed;
      locReport.cleared += r.cleared;
    }
    return r.placed + r.cleared > 0;
  } catch {
    return false; // the tags stay; the next reload tries again
  } finally {
    sweepingLoc = false;
  }
}

// ---- browser/PWA build: backup reminder, install hint, storage protection -------------------------

let storagePersisted: boolean | null = null;

function updateBackupBanner() {
  if (!state.settings?.web) return;
  const s = backupStatus([...state.books, ...state.trashed], getLastBackup(), getSnoozeUntil(), Date.now());
  $("banner-backup").hidden = !s.nudge;
  if (s.nudge) $("banner-backup-text").textContent = t("backup.nudge", { days: s.days });
}

function renderWebStatus() {
  if (!state.settings?.web) return;
  const last = getLastBackup();
  $("s-backup-status").textContent = last
    ? t("settings.backup.last", { date: new Date(last).toLocaleDateString(currentLanguage()) })
    : t("settings.backup.never");
  $("s-persist").textContent = storagePersisted === null ? "" : t(storagePersisted ? "settings.persist.on" : "settings.persist.off");
}

function startWebGuards() {
  if (needsInstallHint(currentInstallEnv())) {
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem("mybooksort.installHintHidden") === "1";
    } catch {
      /* show it */
    }
    $("banner-install").hidden = dismissed;
  }
  void requestPersistentStorage().then((v) => {
    storagePersisted = v;
    renderWebStatus();
  });
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function fail(e: unknown) {
  toast(t("toast.error", { error: errorText(e) }));
}

// ---------------------------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------------------------

function currentList(): Book[] {
  return state.view === "trash" ? state.trashed : state.books;
}

/** Search texts of a book's places (one per copy that has a place or a note), for `loc:`. */
function placeTexts(book: Book): string[] {
  const out: string[] = [];
  for (const c of state.allCopies) {
    if (c.bookUid !== book.uid) continue;
    const text = placeSearchText(state.layout, c.bookcaseUid, c.cellUid, c.note);
    if (text) out.push(text);
  }
  return out;
}

function computeHits(): Hit[] {
  // The Places tab has no format buttons, so the format filter does not apply there (it is kept for the other tabs).
  const format = state.view === "places" ? "" : state.format;
  const hits = search(currentList(), state.query, { format: format || undefined, places: placeTexts });
  if (state.sort === "title") {
    hits.sort((a, b) => collator.compare(a.book.title, b.book.title));
  } else if (state.sort === "author") {
    hits.sort((a, b) => collator.compare(a.book.author, b.book.author) || collator.compare(a.book.title, b.book.title));
  }
  return hits;
}

const PINS_OPEN_KEY = "mybooksort.pinsOpen";

/**
 * The folding "Pinned" section; whether it is open is remembered on the device. In the grid it is the first section of the
 * same grid (its own class, so the list's .pin-section look does not change).
 */
function renderPinSection(pinned: Hit[], grid: boolean): HTMLElement {
  let open = true;
  try {
    open = localStorage.getItem(PINS_OPEN_KEY) !== "0";
  } catch {
    /* storage unavailable: start open */
  }
  const box = h("details", { class: grid ? "grid-pins" : "pin-section" }, h("summary", {}, pinIcon(true), ` ${t("pin.section")}`, h("span", { class: "count" }, ` ${pinned.length}`)));
  (box as HTMLDetailsElement).open = open;
  if (grid) box.append(tileGrid(pinned, false));
  else for (const hit of pinned) box.append(renderCard(hit, false));
  box.addEventListener("toggle", () => {
    try {
      localStorage.setItem(PINS_OPEN_KEY, (box as HTMLDetailsElement).open ? "1" : "0");
    } catch {
      /* ignore */
    }
  });
  return box;
}

function tileGrid(hits: Hit[], inTrash: boolean): HTMLElement {
  const box = h("div", { class: "tile-grid" });
  for (const hit of hits) box.append(renderTile(hit, inTrash));
  return box;
}

function render() {
  const hits = computeHits();
  const list = currentList();
  const inTrash = state.view === "trash";
  rowMenus.close(false); // its row is about to be replaced

  if (state.selecting && !list.length) state.selecting = false; // nothing left to select
  if (state.selecting) {
    // keep only what is visible with the current search and filter, so an action never touches hidden records
    const visibleIds = new Set(hits.map((x) => x.book.id));
    for (const id of state.selected) if (!visibleIds.has(id)) state.selected.delete(id);
  } else {
    state.selected.clear();
  }
  document.getElementById("app")?.classList.toggle("selecting", state.selecting);
  $("btn-select").hidden = state.selecting || list.length === 0 || state.view === "places";

  $("page-title").textContent = t(`tab.${state.view}`);
  $("page-count").textContent = String(list.length);
  $("count-library").textContent = String(state.books.length);
  $("count-trash").textContent = state.trashed.length ? String(state.trashed.length) : "";
  document.querySelectorAll<HTMLElement>(".tab").forEach((tab) => {
    const active = tab.dataset.view === state.view;
    tab.classList.toggle("active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  document.querySelectorAll<HTMLElement>("#format-filter .seg").forEach((b) => {
    b.classList.toggle("active", (b.dataset.format ?? "") === state.format);
  });

  const inPlaces = state.view === "places";
  $("format-filter").hidden = inPlaces;
  (document.querySelector(".toolbar .sort") as HTMLElement).hidden = inPlaces;
  $("view-toggle").hidden = inPlaces;
  document.querySelectorAll<HTMLElement>("#view-toggle [data-view-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.viewMode === state.viewMode)));

  $("trash-bar").hidden = !(inTrash && state.trashed.length > 0);
  $("status").textContent =
    list.length && (state.query.trim() || (state.format && !inPlaces)) ? t("search.results", { shown: hits.length, total: list.length }) : "";

  renderTagbar(list);
  renderActiveTags();

  const container = $("list");
  container.textContent = "";
  container.classList.toggle("places-view", state.view === "places");
  const grid = state.view !== "places" && state.viewMode === "grid";
  container.classList.toggle("grid-view", grid);
  if (state.view === "places") {
    container.append(renderPlacesView(hits));
    clampCells(container);
    if (caseBox?.open) drawCaseBox();
    updateSelectionBar(hits);
    $("btn-more").hidden = true;
  } else {
    // Pinned books sit in their own folding section above the list (not in the Trash), and are left out of the list below it.
    const pinned = inTrash ? [] : hits.filter((x) => isPinned(x.book));
    const rest = inTrash ? hits : hits.filter((x) => !isPinned(x.book));
    const frag = document.createDocumentFragment();
    if (pinned.length) frag.append(renderPinSection(pinned, grid));
    const page = rest.slice(0, state.limit);
    if (grid) {
      // no wrapper when nothing is shown, so the empty list stays hidden and the empty state stands alone
      if (page.length) frag.append(tileGrid(page, inTrash));
    } else {
      for (const hit of page) frag.append(renderCard(hit, inTrash));
    }
    container.append(frag);
    updateSelectionBar(hits);
    $("btn-more").hidden = rest.length <= state.limit;
  }

  // The Places tab draws its own empty state (no bookcases) inside the list; this block covers the rest.
  const kind = emptyKind({ view: state.view, total: list.length, shown: hits.length, hasLayout: listBookcases(state.layout).length > 0 });
  $("empty").hidden = !kind || kind === "places";
  if (kind && kind !== "places") {
    const look = {
      library: [bookIcon, "empty.library.title", "empty.library.hint"],
      trash: [trashIcon, "empty.trash", "empty.trash.hint"],
      noResults: [searchIcon, "empty.noResults", "empty.noResults.hint"],
    } as const;
    const [icon, title, hint] = look[kind];
    $("empty-icon").replaceChildren(icon());
    $("empty-title").textContent = t(title);
    $("empty-hint").textContent = t(hint);
    const clearable = kind === "noResults" && !!state.query.trim();
    $("empty-add").hidden = $("empty-sample").hidden = $("empty-note").hidden = kind !== "library";
    $("empty-clear").hidden = !clearable;
    $("empty-actions").hidden = kind !== "library" && !clearable;
  }
}

// Places view: what the user opened or closed survives re-rendering (every keystroke in the search re-renders).
let openPlaceList: ReturnType<typeof setupPlaceList> = () => undefined;
const copyEditor: CopyEditor = createCopyEditor($("f-copies"), {
  t,
  layout: () => state.layout,
  listCopies: () => api.listCopies(),
  addCopy: (uid) => api.addCopy(uid),
  updateCopy: (uid, input) => api.updateCopy(uid, input),
  deleteCopy: (uid) => api.deleteCopy(uid),
  confirm: (m, ok) => confirmDialog(m, ok),
  lastPlace: readLastPlace,
});
let renderWhere: (body: HTMLElement, book: Book) => boolean = () => false;
const ARRANGE_ENABLED = false; // the arrange (drag and drop) button is switched off for now; the code stays
let pvArrange = false; // arrange mode: every cell is a drop target and the books can be dragged

/** Moves one copy to a cell (or off its place) and offers to undo it. */
async function moveCopy(copyUid: string, target: { bookcaseUid: string; cellUid: string } | null) {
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

function clampCells(root: ParentNode) {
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
async function moveAllFrom(from: { bookcaseUid: string; cellUid: string }, to: { bookcaseUid: string; cellUid: string }) {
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
let openTutorial: () => void = () => undefined;

/** The window of one bookcase: its tiers and cells with the books in them (for the current search). */
function drawCaseBox() {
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

function openCaseBox(uid: string) {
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
function handlePvAction(btn: HTMLElement): boolean {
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

function renderPlacesView(hits: Hit[]): HTMLElement {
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

/** Last tag list drawn in the panel: the list is rebuilt only when a name, a count or the active state changes. */
let lastTagbarKey = "";

function renderTagbar(list: Book[]) {
  const bar = $("tagbar");
  const counts = new Map<string, { tag: string; n: number }>();
  for (const b of list) {
    for (const tag of b.tags) {
      if (isHiddenTag(tag)) continue; // place and status tags are not shown
      const key = tag.toLowerCase();
      const e = counts.get(key);
      if (e) e.n++;
      else counts.set(key, { tag, n: 1 });
    }
  }
  const tokens = state.query.split(/\s+/).map((s) => s.toLowerCase());
  const rows = [...counts.values()]
    .sort((a, b) => b.n - a.n || collator.compare(a.tag, b.tag))
    .map(({ tag, n }) => ({ tag, n, active: tokens.includes(`#${tag.toLowerCase()}`) }));
  (bar.closest(".side-tags") as HTMLElement).hidden = rows.length === 0 || state.view === "places";
  const key = JSON.stringify(rows.map((r) => [r.tag, r.n, r.active]));
  if (key === lastTagbarKey) return;
  lastTagbarKey = key;
  bar.textContent = "";
  for (const { tag, n, active } of rows) {
    bar.append(
      h("button", { type: "button", class: `side-tag${active ? " active" : ""}`, "aria-pressed": String(active), "data-tag": tag },
        h("span", { class: "side-tag-name" }, `#${tag}`),
        h("span", { class: "count" }, String(n)),
      ),
    );
  }
}

/** The `#tag` words of the search as removable chips. Hidden tags (`loc:`, `status:`) still filter but get no chip. */
function renderActiveTags() {
  const box = $("active-tags");
  const seen = new Set<string>();
  box.textContent = "";
  if (state.view !== "places") {
    for (const word of state.query.split(/\s+/)) {
      const tag = word.startsWith("#") ? word.slice(1) : "";
      if (!tag || isHiddenTag(tag) || seen.has(tag.toLowerCase())) continue;
      seen.add(tag.toLowerCase());
      box.append(h("button", { type: "button", class: "chip active-tag", "data-tag": tag, "aria-label": t("filter.removeTag", { tag: `#${tag}` }) }, `#${tag}`, closeIcon()));
    }
  }
  box.hidden = seen.size === 0;
}

const cellLabel = (tier: number, cell: number) => t("place.cell", { tier, cell });

const FORMAT_ICONS: Record<string, () => SVGSVGElement> = { physical: bookIcon, ebook: tabletIcon, edoc: docIcon };

/** `#tag` chip with the search highlight moved past the "#". */
function tagChip(tag: string, ranges: Range[] | undefined): HTMLElement {
  return setHighlighted(h("span", { class: "chip" }), `#${tag}`, (ranges ?? []).map(([s, e]): Range => [s + 1, e + 1]));
}

/** One list row (docs/design.md section 4): format icon, title and author, place, two tags, and the ⋮ menu. */
function renderCard(hit: Hit, inTrash: boolean): HTMLElement {
  const b = hit.book;
  const id = String(b.id);
  const title = setHighlighted(h("h3", { id: `row-title-${id}`, class: "row-title" }), b.title, hit.ranges.title);
  const author = b.author ? setHighlighted(h("span", { class: "author" }), b.author, hit.ranges.author) : h("span", { class: "author unknown" }, t("author.unknown"));
  const main = h("div", { class: "card-main" }, h("div", { class: "row-line" }, title, author));

  const placed = (state.copiesByBook.get(b.uid) ?? [])
    .map((c) => placeText(state.layout, c.bookcaseUid, c.cellUid, cellLabel))
    .filter((x): x is string => !!x);
  if (placed.length) {
    const box = h("div", { class: "places" });
    for (const where of placed) box.append(h("button", { type: "button", class: "place", "data-act": "where", "data-id": id, title: t("where.open") }, placeIcon(), ` ${where}`));
    main.append(box);
  }

  const tags = rowTags(b.tags, hit.tagRanges);
  if (tags.shown.length) {
    const chips = h("div", { class: "chips" });
    for (const i of tags.shown) chips.append(tagChip(b.tags[i], hit.tagRanges[i]));
    if (tags.more) chips.append(h("span", { class: "chip chip-more" }, `+${tags.more}`));
    main.append(chips);
  }

  const line = snippetLine(hit, tags);
  if (line) main.append(line);

  const fmt = formatMark(b);

  if (state.selecting) {
    const on = state.selected.has(b.id);
    const box = h("input", { type: "checkbox", class: "sel-box", "aria-label": t("select.item", { title: b.title }) });
    box.checked = on;
    return h("article", { class: `card row selectable${on ? " selected" : ""}`, "data-id": id }, box, fmt, main);
  }

  return h("article", { class: "card row viewable", "data-id": id }, fmt, main, rowMenuEnd(b, inTrash));
}

/** The one-line search snippet, only when every match is in a field the row or card hides; the full description stays in the book view. */
function snippetLine(hit: Hit, tags: ReturnType<typeof rowTags>): HTMLElement | null {
  const b = hit.book;
  const field = snippetField(hit, tags);
  if (!field) return null;
  const line = h("p", { class: "row-snippet" }, h("span", { class: "row-snippet-label" }, t(`form.${field}`)));
  if (field === "description") {
    const sn = snippet(b.description, hit.ranges.description ?? []);
    line.append(setHighlighted(h("span"), sn.text, sn.ranges));
  } else if (field === "publisher") {
    line.append(setHighlighted(h("span"), b.publisher, hit.ranges.publisher));
  } else {
    for (const i of tags.hiddenMatched) line.append(tagChip(b.tags[i], hit.tagRanges[i]));
  }
  return line;
}

/** Format icon with the format name for screen readers. */
function formatMark(b: Book): HTMLElement {
  const icon = FORMAT_ICONS[b.format ?? ""];
  return h("span", { class: "row-fmt" }, icon ? icon() : null, b.format ? h("span", { class: "sr-only" }, t(`format.${b.format}`)) : null);
}

/** The ⋮ button and its menu, shared by list rows and grid cards. */
function rowMenuEnd(b: Book, inTrash: boolean): HTMLElement {
  const id = String(b.id);
  // The ⋮ menu holds the same data-act buttons the row used to show, so the #list click handler runs them as before.
  const item = (act: string, label: string, cls = "") => h("button", { type: "button", role: "menuitem", tabindex: "-1", class: `row-menu-item${cls}`, "data-act": act, "data-id": id }, label);
  const menu = h("div", { class: "row-menu", id: `row-menu-${id}`, role: "menu", "aria-labelledby": `row-more-${id}`, hidden: "" });
  if (inTrash) {
    menu.append(item("restore", t("action.restore")), item("purge", t("action.deleteForever"), " danger"));
  } else {
    menu.append(item("pin", t(isPinned(b) ? "action.unpin" : "action.pin")), item("edit", t("action.edit")), item("trash", t("action.delete"), " danger"));
  }
  const more = h(
    "button",
    { type: "button", class: "row-more ghost", id: `row-more-${id}`, title: t("action.more"), "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": menu.id, "aria-labelledby": `row-more-label-${id} row-title-${id}` },
    moreIcon(),
    h("span", { class: "sr-only", id: `row-more-label-${id}` }, t("action.more")),
  );
  return h("div", { class: "row-end" }, more, menu);
}

/** The generated cover (design 4.2): a pastel pair picked by uid with title, a thin rule and the author; e-documents get a page. */
function renderCover(b: Book): HTMLElement {
  if (b.format === "edoc") return h("div", { class: "cover doc", "aria-hidden": "true" }, docIcon(), h("span", { class: "cover-title" }, b.title));
  const tone = coverTone(b.uid, `${b.title}\u0000${b.author}`);
  return h("div", { class: `cover tone-${tone}`, "aria-hidden": "true" }, coverIconSvg(coverIcon(b)), h("span", { class: "cover-title" }, b.title), h("span", { class: "cover-author" }, b.author || t("author.unknown")));
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** A `<use>` of one sprite symbol; colour comes from the cover text colour, the symbol's own fill/stroke are left alone. */
function coverIconSvg(id: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "cover-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#${id}`);
  svg.append(use);
  return svg;
}

/**
 * Puts the cover icon sprite (assets/cover-icons.svg, unchanged) into the page once, so `<use href="#cover-…">` works
 * offline and in every webview without fetching. The box is 0×0 instead of display:none, which some WebKit and
 * Android webviews do not resolve `<use>` into (see .cover-sprite in styles.css).
 */
function installCoverSprite(): void {
  const box = h("div", { class: "cover-sprite", "aria-hidden": "true" });
  box.innerHTML = COVER_SPRITE;
  document.body.prepend(box);
}

/**
 * One grid card (design 4.2): cover, then format icon, title, author and ⋮. No tags or place line; those are in the
 * book view. The cover is a button that opens the book view through the same card-tap path as a list row (no data-act).
 */
function renderTile(hit: Hit, inTrash: boolean): HTMLElement {
  const b = hit.book;
  const id = String(b.id);
  const title = setHighlighted(h("h3", { id: `row-title-${id}`, class: "tile-title" }), b.title, hit.ranges.title);
  const author = b.author ? setHighlighted(h("span", { class: "author" }), b.author, hit.ranges.author) : h("span", { class: "author unknown" }, t("author.unknown"));
  const name = h("div", { class: "tile-name" }, formatMark(b), h("div", { class: "tile-text" }, title, author));
  const opens = !inTrash && !state.selecting; // the Trash never opened the book view
  const cover = opens
    ? h("button", { type: "button", class: "tile-cover", "aria-labelledby": `tile-view-${id} row-title-${id}` }, h("span", { class: "sr-only", id: `tile-view-${id}` }, t("dialog.view")), renderCover(b))
    : h("div", { class: "tile-cover" }, renderCover(b));
  const line = snippetLine(hit, rowTags(b.tags, hit.tagRanges, 0)); // no tags on a card, so every matched tag is a hidden match
  const where = placeLine(b);

  if (state.selecting) {
    const on = state.selected.has(b.id);
    const box = h("input", { type: "checkbox", class: "sel-box", "aria-label": t("select.item", { title: b.title }) });
    box.checked = on;
    return h("article", { class: `card tile selectable${on ? " selected" : ""}`, "data-id": id }, box, cover, name, line, where);
  }
  name.append(rowMenuEnd(b, inTrash));
  return h("article", { class: "card tile viewable", "data-id": id }, cover, name, line, where);
}

/**
 * A card has no place line, so a `loc:` search says which place matched ("Location: …"), like the other snippets.
 * It shows the list's place line (current language), not the bilingual search text.
 */
function placeLine(b: Book): HTMLElement | null {
  const locs = parseQuery(state.query).locs;
  if (!locs.length) return null;
  const places = state.allCopies
    .filter((c) => c.bookUid === b.uid)
    .map((c) => ({ search: placeSearchText(state.layout, c.bookcaseUid, c.cellUid, c.note) ?? "", display: placeText(state.layout, c.bookcaseUid, c.cellUid, cellLabel) }));
  const sn = placeDisplaySnippet(places, locs);
  if (!sn) return null;
  return h("p", { class: "row-snippet" }, h("span", { class: "row-snippet-label" }, t("place.legend")), setHighlighted(h("span"), sn.text, sn.ranges));
}

// ⋮ menus: one open at a time (src/rowMenu.ts). A view is cached per button so toggling recognises the open one.
type RowMenu = MenuView & { btn: HTMLButtonElement; menu: HTMLElement };
const rowMenus = createMenuGroup<RowMenu>();
const rowMenuViews = new WeakMap<HTMLButtonElement, RowMenu>();

function rowMenuView(btn: HTMLButtonElement): RowMenu {
  let view = rowMenuViews.get(btn);
  if (view) return view;
  const menu = $(btn.getAttribute("aria-controls")!);
  const items = () => Array.from(menu.querySelectorAll<HTMLButtonElement>("[role=menuitem]"));
  view = {
    btn,
    menu,
    setOpen(open) {
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      if (!open) return;
      const pos = placeMenu(btn.getBoundingClientRect(), menu.offsetWidth, menu.offsetHeight, window.innerWidth, window.innerHeight);
      menu.style.left = `${pos.left}px`;
      menu.style.top = `${pos.top}px`;
    },
    count: () => items().length,
    focusItem: (i) => items()[i]?.focus({ preventScroll: true }),
    focusButton: () => btn.focus({ preventScroll: true }),
    activate: (i) => items()[i]?.click(),
  };
  rowMenuViews.set(btn, view);
  return view;
}

/** After a menu action redraws the list, focus the same book's ⋮ again (unless something else, like a dialog, took it). */
function refocusRowMenu(id: number) {
  const el = document.activeElement;
  if (el && el !== document.body) return;
  document.getElementById(`row-more-${id}`)?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------------------------
// Selection mode
// ---------------------------------------------------------------------------------------------

function updateSelectionBar(hits: Hit[]) {
  const bar = $("selbar");
  bar.hidden = !state.selecting;
  if (!state.selecting) return;
  const inTrash = state.view === "trash";
  const n = state.selected.size;
  const all = hits.length > 0 && hits.every((x) => state.selected.has(x.book.id));
  $("sel-count").textContent = n ? t("select.count", { n }) : t("select.countNone");
  const box = $<HTMLInputElement>("sel-all");
  box.checked = all;
  box.indeterminate = n > 0 && !all;
  box.disabled = hits.length === 0;
  $("sel-export").hidden = inTrash;
  $("sel-restore").hidden = !inTrash;
  $("sel-delete").textContent = inTrash ? t("select.purge") : t("select.delete");
  for (const id of ["sel-export", "sel-restore", "sel-delete"]) $<HTMLButtonElement>(id).disabled = n === 0;
}

function enterSelection() {
  state.selecting = true;
  state.selected.clear();
  render();
}

function exitSelection() {
  state.selecting = false;
  state.selected.clear();
  render();
}

function toggleSelected(id: number, card: HTMLElement | null) {
  const on = !state.selected.has(id);
  if (on) state.selected.add(id);
  else state.selected.delete(id);
  if (card) {
    card.classList.toggle("selected", on);
    const box = card.querySelector<HTMLInputElement>(".sel-box");
    if (box) box.checked = on;
  }
  updateSelectionBar(computeHits());
}

/** "Select all" always means everything the current search and filter shows, not only the first page. */
function toggleSelectAll() {
  const hits = computeHits();
  const all = hits.length > 0 && hits.every((x) => state.selected.has(x.book.id));
  state.selected.clear();
  if (!all) for (const x of hits) state.selected.add(x.book.id);
  render();
}

async function eachSelected(fn: (id: number) => Promise<void>): Promise<number> {
  let done = 0;
  for (const id of [...state.selected]) {
    await fn(id);
    done++;
  }
  return done;
}

async function selectionDelete() {
  const ids = [...state.selected];
  const n = ids.length;
  if (!n) return;
  try {
    if (state.view === "trash") {
      if (!(await confirmDialog(t("confirm.purgeN", { n }), t("select.purge")))) return;
      await eachSelected((id) => api.purgeBook(id));
      exitSelection();
      await reload();
      toast(t("toast.purgedN", { n }));
    } else {
      if (!(await confirmDialog(t("confirm.trashN", { n }), t("select.delete")))) return;
      await eachSelected((id) => api.trashBook(id));
      exitSelection();
      await reload();
      toast(t("toast.trashedN", { n }), {
        label: t("action.undo"),
        run: () => void Promise.all(ids.map((id) => api.restoreBook(id))).then(reload).catch(fail),
      });
    }
  } catch (err) {
    await reload().catch(() => undefined); // some records may already have been changed
    fail(err);
  }
}

async function selectionRestore() {
  const n = state.selected.size;
  if (!n) return;
  try {
    await eachSelected((id) => api.restoreBook(id));
    exitSelection();
    await reload();
    toast(t("toast.restoredN", { n }));
  } catch (err) {
    await reload().catch(() => undefined);
    fail(err);
  }
}

async function selectionExport() {
  const ids = [...state.selected];
  const n = ids.length;
  if (!n) return;
  try {
    if (state.settings?.mobile || state.settings?.web) {
      const done = await exportCsvMobile("share", { ids, say: (m) => toast(m) });
      if (done) exitSelection();
      return;
    }
    const path = await api.exportCsv(t("settings.export.pick"), ids);
    if (path) {
      toast(t("toast.exportedTo", { n, path }));
      exitSelection();
    }
  } catch (err) {
    fail(err);
  }
}

// Pick a search placeholder that fits the box: full tip, else short label, else the short label cut
// at a character boundary and closed with a single "…" (never a dangling fragment after it).
let phCanvas: CanvasRenderingContext2D | null = null;
function fitSearchPlaceholder() {
  const el = $<HTMLInputElement>("search");
  const cs = getComputedStyle(el);
  const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
  const full = t("search.placeholder").replace(/\s+/g, " ");
  const short = t("search.placeholder.short");
  if (avail <= 0) {
    el.placeholder = full;
    return;
  }
  phCanvas ??= document.createElement("canvas").getContext("2d");
  const ctx = phCanvas;
  if (!ctx) {
    el.placeholder = short;
    return;
  }
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const fits = (s: string) => ctx.measureText(s).width <= avail;
  if (fits(full)) el.placeholder = full;
  else if (fits(short)) el.placeholder = short;
  else {
    // Prefer cutting at a word boundary ("Search title, author,…"); fall back to characters.
    const closed = (s: string) => s.replace(/[\s,.;:、，]+$/, "") + "…";
    const words = short.replace(/…$/, "").trim().split(" ");
    while (words.length > 1 && !fits(closed(words.join(" ")))) words.pop();
    let out = closed(words.join(" "));
    if (!fits(out)) {
      const chars = Array.from(words[0]);
      while (chars.length > 1 && !fits(closed(chars.join("")))) chars.pop();
      out = closed(chars.join(""));
    }
    el.placeholder = out;
  }
}

function rebuildLocalizedUi() {
  applyStaticTranslations();
  fitSearchPlaceholder();
  const sort = $<HTMLSelectElement>("sort");
  sort.textContent = "";
  for (const [value, key] of [["relevance", "sort.relevance"], ["title", "sort.title"], ["author", "sort.author"]] as const) {
    sort.append(h("option", { value }, t(key)));
  }
  sort.value = state.sort;
  render();
  updateWarningBanner();
  if ($<HTMLDialogElement>("settings-dialog").open) renderSettings();
}

// ---------------------------------------------------------------------------------------------
// Toast and confirm
// ---------------------------------------------------------------------------------------------

let toastTimer: number | undefined;
let toastFill: number | undefined;
let toastHome: { parent: HTMLElement; next: Node | null } | null = null;

/** Puts the toast in the top open modal, or back in its place in #app; true when it moved. */
function placeToast(el: HTMLElement): boolean {
  toastHome ??= { parent: el.parentElement as HTMLElement, next: el.nextSibling };
  const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")];
  const active = document.activeElement?.closest<HTMLDialogElement>("dialog[open]") ?? null;
  const host = pickToastHost<HTMLElement>(active, open, toastHome.parent);
  if (el.parentElement === host) return false;
  if (host === toastHome.parent) host.insertBefore(el, toastHome.next);
  else host.append(el);
  return true;
}

// Every way a dialog closes (buttons, Esc, back navigation) ends in its close event; the toast leaves with the
// dialog but keeps its message and timer.
document.addEventListener(
  "close",
  (e) => {
    const el = document.getElementById("toast");
    if (el && e.target instanceof HTMLDialogElement && e.target.contains(el)) placeToast(el);
  },
  true,
);

function toast(message: string, action?: { label: string; run: () => void }) {
  const el = $("toast");
  const moved = placeToast(el);
  el.textContent = "";
  const fill = () => {
    el.textContent = "";
    if (message) el.append(h("span", {}, message));
    if (action) {
      const btn = h("button", { type: "button" }, action.label);
      btn.addEventListener("click", () => {
        el.hidden = true;
        action.run();
      });
      el.append(btn);
    }
  };
  window.cancelAnimationFrame(toastFill ?? 0);
  // A live region that just moved may not announce a change made in the same frame: fill it on the next one.
  if (moved) toastFill = window.requestAnimationFrame(fill);
  else fill();
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), action ? 7000 : 4500);
}

function confirmDialog(message: string, okLabel: string): Promise<boolean> {
  const dlg = $<HTMLDialogElement>("confirm-dialog");
  $("confirm-text").textContent = message;
  $("confirm-ok").textContent = okLabel;
  dlg.returnValue = "";
  return new Promise((resolve) => {
    dlg.addEventListener("close", () => resolve(dlg.returnValue === "ok"), { once: true });
    dlg.showModal();
  });
}

/** Asks what to do with rows that match existing records. Resolves to `null` if cancelled. */
function chooseImportMode(preview: ImportPreview): Promise<ImportMode | null> {
  const dlg = $<HTMLDialogElement>("import-dialog");
  $("import-counts").textContent = t("import.counts", { existing: preview.existing, new: preview.new });
  const ignored = $("import-ignored");
  ignored.hidden = preview.ignored === 0;
  ignored.textContent = preview.ignored ? t("import.ignored", { ignored: preview.ignored }) : "";
  dlg.returnValue = "";
  return new Promise((resolve) => {
    dlg.addEventListener(
      "close",
      () => resolve(dlg.returnValue === "skip" || dlg.returnValue === "merge" || dlg.returnValue === "overwrite" ? dlg.returnValue : null),
      { once: true },
    );
    dlg.showModal();
  });
}

/** Previews a CSV, asks what to do with duplicates (only if there are any), then imports it. */
async function importCsvFlow(text: string): Promise<void> {
  const preview = await api.previewImportCsv(text);
  let mode: ImportMode = "skip";
  if (preview.existing > 0) {
    const chosen = await chooseImportMode(preview);
    if (!chosen) return;
    mode = chosen;
  }
  const sum = await api.importCsvText(text, mode);
  const loc: LocResult = { placed: 0, cleared: 0, left: 0 };
  locReport = loc;
  try {
    await reload(); // also applies the `#loc:` place tags of the imported books
  } finally {
    locReport = null;
  }
  loc.left = state.books.filter((b) => b.tags.some(isLocTag)).length;
  const base =
    mode === "skip"
      ? t("settings.imported", { added: sum.added, skipped: sum.skipped })
      : t("settings.importedUpdate", { added: sum.added, updated: sum.updated, unchanged: sum.unchanged, skipped: sum.skipped });
  setSettingsMessage(loc.placed + loc.left > 0 ? `${base} ${t("settings.importedLoc", { placed: loc.placed, left: loc.left })}` : base);
}

/** Adds the sample books through the ordinary CSV import, so they are stored exactly like an imported file. */
async function importSample(): Promise<void> {
  const btn = $<HTMLButtonElement>("empty-sample");
  btn.disabled = true;
  try {
    const sum = await api.importCsvText(SAMPLE_CSV, "skip");
    await reload();
    toast(t("toast.sampleAdded", { n: sum.added }));
  } catch (err) {
    toast(t("toast.error", { error: errorText(err) }));
  } finally {
    btn.disabled = false;
  }
}

/** Asks how to apply a full backup. Replace needs a second, explicit confirmation. */
async function chooseBackupMode(preview: BackupPreview): Promise<BackupMode | null> {
  const dlg = $<HTMLDialogElement>("backup-dialog");
  $("backup-counts").textContent = t("backupImport.counts", {
    books: preview.books,
    newBooks: preview.newBooks,
    copies: preview.copies,
    templates: preview.templates,
    floors: preview.floors,
  });
  dlg.returnValue = "";
  const picked = await new Promise<string>((resolve) => {
    dlg.addEventListener("close", () => resolve(dlg.returnValue), { once: true });
    dlg.showModal();
  });
  if (picked === "merge") return "merge";
  if (picked === "replace") return (await confirmDialog(t("backupImport.replaceConfirm"), t("backupImport.replaceOk"))) ? "replace" : null;
  return null;
}

/** Previews a full backup, asks merge or replace, applies it and reloads the list. */
async function importBackupFlow(text: string): Promise<void> {
  const preview = await api.previewBackup(text);
  const mode = await chooseBackupMode(preview);
  if (!mode) return;
  const sum = await api.importBackupText(text, mode);
  await reload();
  const { replaced, clearedLocations: _c, ...counts } = sum;
  const base = replaced ? t("settings.backup.replaced", counts) : t("settings.backup.merged", counts);
  setSettingsMessage(sum.clearedLocations ? `${base} ${t("settings.backup.cleared", { cleared: sum.clearedLocations })}` : base);
}

// ---------------------------------------------------------------------------------------------
// Add / edit dialog
// ---------------------------------------------------------------------------------------------

function createTagInput(root: HTMLElement) {
  const input = root.querySelector("input") as HTMLInputElement;
  let tags: string[] = [];

  const redraw = () => {
    root.querySelectorAll(".chip").forEach((c) => c.remove());
    tags.forEach((tag, i) => {
      const remove = h("button", { type: "button", "aria-label": `${t("action.delete")} #${tag}` }, closeIcon());
      remove.addEventListener("click", () => {
        tags.splice(i, 1);
        redraw();
        input.focus();
      });
      root.insertBefore(h("span", { class: "chip", "data-tag": tag }, `#${tag}`, remove), input);
    });
  };
  const commit = (raw: string) => {
    for (const piece of raw.split(/[\s,]+/)) {
      const tag = piece.replace(/^#+/, "").trim();
      if (tag && !tags.some((x) => x.toLowerCase() === tag.toLowerCase())) tags.push(tag);
    }
    redraw();
  };
  const flushComplete = () => {
    const v = input.value;
    if (!/[\s,]/.test(v)) return;
    const trailing = /[\s,]$/.test(v);
    const parts = v.split(/[\s,]+/);
    const rest = trailing ? "" : (parts.pop() ?? "");
    commit(parts.join(" "));
    input.value = rest;
  };

  input.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return; // IME (Korean) composition in progress
    if (e.key === "Enter" || e.key === "," || e.key === " ") {
      if (input.value.trim()) {
        e.preventDefault();
        commit(input.value);
        input.value = "";
      } else if (e.key !== "Enter") {
        e.preventDefault();
      }
    } else if (e.key === "Backspace" && !input.value && tags.length) {
      tags.pop();
      redraw();
    }
  });
  input.addEventListener("input", (e) => {
    if (!(e as InputEvent).isComposing) flushComplete();
  });
  input.addEventListener("compositionend", flushComplete);
  input.addEventListener("blur", () => {
    if (input.value.trim()) {
      commit(input.value);
      input.value = "";
    }
  });
  root.addEventListener("click", (e) => {
    if (e.target === root) input.focus();
  });

  return {
    get: () => {
      if (input.value.trim()) {
        commit(input.value);
        input.value = "";
      }
      return [...tags];
    },
    set: (next: string[]) => {
      tags = [...next];
      input.value = "";
      redraw();
    },
  };
}

const tagInput = createTagInput($("f-tags"));
let editing: Book | null = null;
let duplicateAcknowledged = false;

function dupKey(title: string, author: string) {
  return `${title.trim().toLowerCase()}\u001f${author.trim().toLowerCase()}`;
}

function setDuplicateWarning(show: boolean) {
  duplicateAcknowledged = show;
  $("dup-warning").hidden = !show;
  $("book-save").textContent = t(show ? "action.saveAnyway" : "action.save");
}

/** The title is the only required field; its message shows after leaving it empty or trying to save. */
function setTitleError(show: boolean) {
  if (show) $("f-title").setAttribute("aria-invalid", "true");
  else $("f-title").removeAttribute("aria-invalid");
  $("f-title-error").textContent = show ? t("form.titleRequired") : "";
}

// ---- place picker in the book dialog: floor, bookcase, cell (+ a note) for the book's first copy ----

const LAST_PLACE_KEY = "mybooksort.lastPlace";
function readLastPlace(): { bookcaseUid: string; cellUid: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_PLACE_KEY) ?? "null") as { bookcaseUid?: string; cellUid?: string } | null;
    return v?.bookcaseUid && v.cellUid ? { bookcaseUid: v.bookcaseUid, cellUid: v.cellUid } : null;
  } catch {
    return null;
  }
}

function fillOptions(sel: HTMLSelectElement, items: { value: string; text: string }[], blank: string, value: string) {
  sel.replaceChildren(h("option", { value: "" }, blank), ...items.map((i) => h("option", { value: i.value }, i.text)));
  sel.value = items.some((i) => i.value === value) ? value : "";
}

function placeFloorChanged(bookcaseUid = "", cellUid = "") {
  const floorId = $<HTMLSelectElement>("f-floor").value;
  const cases = listBookcases(state.layout).filter((b) => b.floorId === floorId);
  fillOptions($<HTMLSelectElement>("f-case"), cases.map((b) => ({ value: b.uid, text: b.label })), t("place.none"), bookcaseUid);
  placeCaseChanged(cellUid);
}

function placeCaseChanged(cellUid = "") {
  const bc = listBookcases(state.layout).find((b) => b.uid === $<HTMLSelectElement>("f-case").value);
  const cells = bc ? cellOptions(bc.template) : [];
  fillOptions($<HTMLSelectElement>("f-cell"), cells.map((c) => ({ value: c.id, text: cellLabel(c.tier, c.cell) })), t("place.none"), cellUid);
  $<HTMLSelectElement>("f-cell").disabled = !bc;
}

/** Shows the picker for a book's copy; a new book starts at the place used last. */
function fillPlace(copy?: BookCopy) {
  const cases = listBookcases(state.layout);
  const many = state.librarian && cases.length > 0;
  $("f-place").hidden = cases.length === 0 || many;
  $("f-copies").hidden = !many;
  $("f-place-empty").hidden = cases.length > 0;
  if (many) {
    const mine = editing ? (state.copiesByBook.get(editing.uid) ?? []) : [];
    copyEditor.load(mine, !editing);
    return;
  }
  if (!cases.length) return;
  const start = copy ? { bookcaseUid: copy.bookcaseUid ?? "", cellUid: copy.cellUid ?? "" } : (readLastPlace() ?? { bookcaseUid: "", cellUid: "" });
  const bc = cases.find((b) => b.uid === start.bookcaseUid);
  const floors = [...new Map(cases.map((b) => [b.floorId, b.floorName])).entries()].map(([value, text]) => ({ value, text }));
  fillOptions($<HTMLSelectElement>("f-floor"), floors, t("place.none"), bc?.floorId ?? preferredFloor(floors.map((f) => f.value)));
  placeFloorChanged(bc ? start.bookcaseUid : "", bc ? start.cellUid : "");
  $<HTMLInputElement>("f-place-note").value = copy?.note ?? "";
}

/** Writes the picker's choice to the book's first copy (only when it differs), and remembers it. */
async function savePlace(book: Book) {
  if (!$("f-copies").hidden) {
    const saved = await copyEditor.apply(book.uid);
    if (saved) {
      try {
        localStorage.setItem(LAST_PLACE_KEY, JSON.stringify(saved));
      } catch {
        /* remembering is a convenience */
      }
    }
    return;
  }
  if ($("f-place").hidden) return;
  const cell = $<HTMLSelectElement>("f-cell").value;
  const bookcaseUid = cell ? $<HTMLSelectElement>("f-case").value : null;
  const note = $<HTMLInputElement>("f-place-note").value.trim();
  const copy = (await api.listCopies()).find((c) => c.bookUid === book.uid);
  if (!copy) return;
  if ((copy.bookcaseUid ?? null) === bookcaseUid && (copy.cellUid ?? null) === (cell || null) && copy.note === note) return;
  await api.updateCopy(copy.uid, { bookcaseUid, cellUid: cell || null, note });
  if (cell && bookcaseUid) {
    try {
      localStorage.setItem(LAST_PLACE_KEY, JSON.stringify({ bookcaseUid, cellUid: cell }));
    } catch {
      /* remembering is a convenience */
    }
  }
}

/** View mode: a read-only detail view of the book, with the floor plan. "Edit" switches the dialog to the form,
 *  which stays filled underneath (hidden) the whole time. */
let viewing = false;

/** A copy box named "Copy: <label>"; its text span gets the id `<id>-text`. */
function viewCopyBox(id: string, value: string, labelKey: string): HTMLElement {
  return makeCopyBox(value, `${t("copy.button")}: ${t(labelKey)}`, `${id}-text`);
}

/** Shows a value in a copy box, or nothing (null = hide the row). */
function fillViewValue(id: string, value: string | null, labelKey: string, rowId?: string) {
  if (rowId) $(rowId).hidden = value === null;
  $(id).replaceChildren(value === null ? "" : viewCopyBox(id, value, labelKey));
}

function renderBookView(book: Book) {
  const v = bookViewFields(book);
  const format = $("bv-format");
  format.hidden = !v.formatKey;
  format.textContent = v.formatKey ? t(v.formatKey) : "";
  $("book-dialog-title").replaceChildren(viewCopyBox("bv-title", v.title, "form.title"));
  if (v.author === null) $("bv-author").replaceChildren(h("span", { class: "bv-unknown" }, t("author.unknown")));
  else fillViewValue("bv-author", v.author, "form.author");
  fillViewValue("bv-publisher", v.publisher, "form.publisher", "bv-publisher-row");
  fillViewValue("bv-desc", v.description, "form.description", "bv-desc-row");
  $("bv-tags-row").hidden = v.tags.length === 0;
  $("bv-tags").replaceChildren(...v.tags.map((tag) => h("span", { class: "chip" }, `#${tag}`)));
  const where = $("f-where");
  where.hidden = !renderWhere(where, book);
  $("bv-where-row").hidden = where.hidden;
}

function setViewing(on: boolean) {
  viewing = on;
  const dlg = $<HTMLDialogElement>("book-dialog");
  dlg.classList.toggle("viewing", on);
  // in view mode the heading holds a copy box named "Copy: Title"; name the dialog by the title text itself
  dlg.setAttribute("aria-labelledby", on ? "bv-title-text" : "book-dialog-title");
  $("book-view").hidden = !on;
  $("book-fields").hidden = on;
  if (on) {
    setDuplicateWarning(false);
    renderBookView(editing!);
  } else {
    $("bv-format").hidden = true;
    $("f-where").hidden = true;
    $("book-dialog-title").textContent = t(editing ? "dialog.edit" : "dialog.add");
    fillPlace(editing ? state.copies.get(editing.uid) : undefined);
  }
  $("book-save").textContent = t(on ? "action.edit" : duplicateAcknowledged ? "action.saveAnyway" : "action.save");
  $("book-cancel").textContent = t(on ? "action.close" : "action.cancel");
}

function openBookDialog(book?: Book, view = false) {
  editing = book ?? null;
  $("book-dialog-title").textContent = t(book ? "dialog.edit" : "dialog.add");
  $<HTMLInputElement>("f-title").value = book?.title ?? "";
  $<HTMLInputElement>("f-author").value = book?.author ?? "";
  $<HTMLInputElement>("f-publisher").value = book?.publisher ?? "";
  $<HTMLTextAreaElement>("f-desc").value = book?.description ?? "";
  $<HTMLSelectElement>("f-format").value = book?.format ?? "";
  tagInput.set(book?.tags ?? []);
  fillPlace(book ? state.copies.get(book.uid) : undefined);
  const options = $("tag-options");
  options.textContent = "";
  const all = new Set<string>();
  for (const b of state.books) b.tags.forEach((tag) => !isHiddenTag(tag) && all.add(tag));
  [...all].sort(collator.compare).forEach((tag) => options.append(h("option", { value: tag })));
  setDuplicateWarning(false);
  setTitleError(false);
  setViewing(view && !!book);
  const dlg = $<HTMLDialogElement>("book-dialog");
  const body = dlg.querySelector<HTMLElement>(".dialog-body")!;
  body.tabIndex = -1;
  dlg.showModal();
  if (viewing) {
    // Read-only: no field should grab the focus (a browser may scroll it into view, e.g. down to the last field).
    body.focus({ preventScroll: true });
    body.scrollTop = 0;
    requestAnimationFrame(() => {
      body.scrollTop = 0;
    });
    window.setTimeout(() => {
      body.scrollTop = 0;
    }, 120);
  } else $<HTMLInputElement>("f-title").focus();
}

async function submitBook(e: Event) {
  e.preventDefault();
  if (viewing) {
    setViewing(false); // the "Edit" button of the read-only view
    $<HTMLInputElement>("f-title").focus();
    return;
  }
  const input: BookInput = {
    title: $<HTMLInputElement>("f-title").value,
    author: $<HTMLInputElement>("f-author").value,
    publisher: $<HTMLInputElement>("f-publisher").value,
    tags: tagInput.get(),
    description: $<HTMLTextAreaElement>("f-desc").value,
    format: $<HTMLSelectElement>("f-format").value,
  };
  if (!input.title.trim()) {
    // our own message instead of the browser bubble (the form is novalidate), for the button and Enter alike
    setTitleError(true);
    $<HTMLInputElement>("f-title").focus();
    return;
  }
  const key = dupKey(input.title, input.author);
  const isDuplicate = state.books.some((b) => b.id !== editing?.id && dupKey(b.title, b.author) === key);
  if (isDuplicate && !duplicateAcknowledged) {
    setDuplicateWarning(true);
    return;
  }
  try {
    const saved = editing ? await api.updateBook(editing.id, input) : await api.addBook(input);
    await savePlace(saved);
    $<HTMLDialogElement>("book-dialog").close();
    await reload();
    toast(t(editing ? "toast.saved" : "toast.added", { title: saved.title }));
  } catch (err) {
    fail(err);
  }
}

// ---------------------------------------------------------------------------------------------
// Card actions
// ---------------------------------------------------------------------------------------------

async function onCardAction(act: string, id: number) {
  const book = [...state.books, ...state.trashed].find((b) => b.id === id);
  if (!book) return;
  try {
    if (act === "edit") {
      openBookDialog(book);
    } else if (act === "where" || act === "view") {
      openBookDialog(book, true);
    } else if (act === "pin") {
      await api.updateBook(id, { title: book.title, author: book.author, publisher: book.publisher, tags: withPin(book.tags, !isPinned(book)), description: book.description, format: book.format });
      await reload();
    } else if (act === "trash") {
      await api.trashBook(id);
      await reload();
      toast(t("toast.trashed", { title: book.title }), {
        label: t("action.undo"),
        run: () => void api.restoreBook(id).then(reload).catch(fail),
      });
    } else if (act === "restore") {
      await api.restoreBook(id);
      await reload();
      toast(t("toast.restored", { title: book.title }));
    } else if (act === "purge") {
      if (await confirmDialog(t("confirm.purge", { title: book.title }), t("action.deleteForever"))) {
        await api.purgeBook(id);
        await reload();
        toast(t("toast.purged", { title: book.title }));
      }
    }
  } catch (err) {
    fail(err);
  }
}

async function emptyTrash() {
  const n = state.trashed.length;
  if (!n) return;
  if (await confirmDialog(t("confirm.emptyTrash", { n }), t("action.emptyTrash"))) {
    try {
      const removed = await api.emptyTrash();
      await reload();
      toast(t("toast.trashEmptied", { n: removed }));
    } catch (err) {
      fail(err);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------------------------

let settingsMsgTimer = 0;

/** The message banner at the top of the settings window. Successes fade after a few seconds, errors stay. */
function setSettingsMessage(text: string, isError = false) {
  const box = $("s-message");
  window.clearTimeout(settingsMsgTimer);
  box.classList.toggle("error", isError);
  if (!text) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  box.replaceChildren(h("span", { class: "msg-ico", "aria-hidden": "true" }, isError ? alertIcon() : checkIcon()), h("span", { class: "msg-text" }, text));
  box.hidden = false;
  if (!isError) settingsMsgTimer = window.setTimeout(() => setSettingsMessage(""), 6000);
}

function setSettingsError(text: string) {
  setSettingsMessage(text, true);
}

function fillSelect(id: string, options: readonly (readonly [string, string])[], value: string) {
  const sel = $<HTMLSelectElement>(id);
  sel.textContent = "";
  for (const [v, label] of options) sel.append(h("option", { value: v }, label));
  sel.value = value;
}

function renderSettings() {
  const s = state.settings;
  const langSelect = $<HTMLSelectElement>("s-language");
  langSelect.textContent = "";
  langSelect.append(h("option", { value: "auto" }, t("settings.language.auto")));
  for (const l of languages) langSelect.append(h("option", { value: l.code }, l.name));
  langSelect.value = getLanguagePreference();

  fillSelect("s-mode", MODES.map((m) => [m, t(`settings.mode.${m}`)]), getModePreference());
  fillSelect("s-palette", PALETTES.map((p) => [p.id, t(p.nameKey)]), getPalette());
  // With a single palette installed there is nothing to choose, so the picker stays hidden.
  $("s-palette").hidden = $("s-palette-label").hidden = PALETTES.length < 2;
  fillSelect("s-size", TEXT_SIZES.map((v) => [v, t(`settings.textSize.${v}`)]), getTextSize());

  renderWebStatus();
  if (s) {
    $("s-path").textContent = s.dataDir;
    $("s-default-badge").hidden = !s.isDefault;
    $<HTMLButtonElement>("s-reset").disabled = s.isDefault;
    $<HTMLButtonElement>("s-reveal").disabled = !inTauri;
    $<HTMLButtonElement>("s-change").disabled = !inTauri;
    $("s-version").textContent = t("settings.version", { version: s.version });
  }
}

async function applyRelocation(r: { settings: Settings; reusedExisting: boolean }) {
  state.settings = r.settings;
  await reload();
  renderSettings();
  updateWarningBanner();
  setSettingsMessage(t(r.reusedExisting ? "settings.folder.reused" : "settings.folder.copied"));
}

async function openSettings() {
  state.settings = await api.getSettings();
  setSettingsMessage("");
  renderSettings();
  $<HTMLDialogElement>("settings-dialog").showModal();
}

/** Mobile export: hand the CSV to the system share sheet, or copy it if sharing files is unavailable. */
/** Returns true if the file was handed over (shared, downloaded or copied); false if the user cancelled. */
/** Browser build: hands the CSV to the browser as a download (Android: Downloads folder). */
interface AndroidFiles {
  shareCsv(name: string, text: string, note: string): boolean;
  saveCsv(name: string, text: string): boolean;
}
/** The Kotlin file bridge, present only in the Android app. */
function androidFiles(): AndroidFiles | null {
  const b = (window as unknown as { MybooksortFiles?: Partial<AndroidFiles> }).MybooksortFiles;
  return b && typeof b.shareCsv === "function" && typeof b.saveCsv === "function" ? (b as AndroidFiles) : null;
}

function downloadCsvFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Mobile/browser export. "share" opens the system share sheet (falling back to a download in a
 * browser, or the clipboard in the app); "save" always downloads a file (browser build only), which
 * is the dependable way to keep a copy on the device when the share sheet has no "save" target.
 */
async function exportCsvMobile(
  how: "share" | "save" = "share",
  opts: { ids?: number[]; say?: (message: string) => void; json?: boolean } = {},
): Promise<boolean> {
  const say = opts.say ?? setSettingsMessage;
  const partial = !!opts.ids; // a selection, not a full backup: does not silence the backup reminder
  const json = !!opts.json; // the full backup (JSON) instead of the CSV
  const text = json ? await api.exportBackupText() : await api.exportCsvText(opts.ids);
  const file = new File([text], json ? "mybooksort-backup.json" : partial ? "mybooksort-selection.csv" : "mybooksort-export.csv", {
    type: json ? "application/json" : "text/csv",
  });
  const kind = json ? "JSON" : "CSV";

  // Android app: the WebView has no Web Share API, so the Kotlin FileBridge opens the system share sheet
  // (or saves to Downloads). If it is missing or fails, fall through to the clipboard below.
  const files = androidFiles();
  if (files && !state.settings?.web) {
    if (how === "save") {
      if (files.saveCsv(file.name, text)) {
        say(t("settings.savedDownloads"));
        return true;
      }
    } else if (files.shareCsv(file.name, text, `mybooksort ${kind} ${partial ? "export" : "backup"} (${new Date().toISOString().slice(0, 10)})`)) {
      say(t("settings.shared"));
      return true;
    }
  }
  if (how === "share" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      // iOS: files only, because a title or text makes it save an extra text file next to the CSV.
      // Android: also pass a subject and a short note, so mail and chat apps that ignore the file
      // still send something recognizable (the file is attached by apps that accept it).
      const android = !!state.settings?.web && /android/i.test(navigator.userAgent);
      await navigator.share(
        android
          ? { files: [file], title: "mybooksort", text: `mybooksort ${kind} ${partial ? "export" : "backup"} (${new Date().toISOString().slice(0, 10)})` }
          : { files: [file] },
      );
      say(t("settings.shared"));
      if (!partial) noteBackup();
      return true;
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return false; // user closed the share sheet
    }
  }
  if (state.settings?.web) {
    downloadCsvFile(file);
    say(json ? t("settings.backup.downloaded") : t("settings.downloaded"));
    if (!partial) noteBackup();
    return true;
  }
  // copyText also works where navigator.clipboard is missing (plain http on a LAN address)
  if (!(await copyText(text, document.querySelector<HTMLElement>("dialog[open]") ?? document.body))) throw new Error(t("copy.failed"));
  say(json ? t("settings.backup.copied") : t("settings.copied"));
  return true;
}

/** Browser build: remember that the records were exported, which silences the backup reminder. */
function noteBackup() {
  if (!state.settings?.web) return;
  markBackedUp();
  updateBackupBanner();
  renderWebStatus();
}

async function revealLibraryFolder() {
  const s = state.settings;
  if (!s) return;
  try {
    const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
    const sep = s.dataDir.includes("\\") ? "\\" : "/";
    await revealItemInDir(`${s.dataDir.replace(/[\\/]$/, "")}${sep}mybooksort.db`);
  } catch (err) {
    setSettingsError(errorText(err));
  }
}

function updateWarningBanner() {
  const w = state.settings?.warning ?? null;
  $("banner-warning").hidden = !w;
  $("banner-warning-text").textContent = w ? t("warning.folderUnavailable", { dir: w.dir, error: w.error }) : "";
}

// ---------------------------------------------------------------------------------------------
// Updates
// ---------------------------------------------------------------------------------------------

let pendingUpdate: PendingUpdate | null = null;

function showUpdateBanner(update: PendingUpdate) {
  pendingUpdate = update;
  $("banner-update-text").textContent = t("update.available", { version: update.version });
  $("banner-update").hidden = false;
}

// Android sideload builds cannot install updates themselves: the banner just points at the release page.
let pendingRelease: LatestRelease | null = null;

function showReleaseBanner(rel: LatestRelease) {
  pendingRelease = rel;
  $("banner-update-text").textContent = t("update.available", { version: rel.version });
  $("banner-update-install").hidden = true;
  $("banner-update-open").hidden = false;
  $("banner-update").hidden = false;
}

async function openReleasePage() {
  const url = pendingRelease?.url ?? RELEASES_URL;
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}

// Browser/PWA build: a newer build is installed in the background and waits for the user to reload.
function showReloadBanner(apply: () => void) {
  $("banner-update-text").textContent = t("update.ready");
  $("banner-update-install").hidden = true;
  $("banner-update-open").hidden = true;
  const btn = $("banner-update-reload");
  btn.hidden = false;
  btn.onclick = () => {
    btn.setAttribute("disabled", "");
    apply();
  };
  $("banner-update").hidden = false;
}

function dismissUpdateBanner() {
  if (pendingRelease) dismissRelease(pendingRelease.version);
  $("banner-update").hidden = true;
}

async function installUpdate() {
  if (!pendingUpdate) return;
  const btn = $<HTMLButtonElement>("banner-update-install");
  btn.disabled = true;
  try {
    await pendingUpdate.install((pct) => {
      $("banner-update-text").textContent = t("update.downloading", { percent: pct ?? "…" });
    });
  } catch (err) {
    btn.disabled = false;
    $("banner-update-text").textContent = t("settings.updateFailed", { error: errorText(err) });
  }
}

async function manualUpdateCheck() {
  const btn = $<HTMLButtonElement>("s-update");
  if (state.settings?.mobile) {
    btn.disabled = true;
    setSettingsMessage(t("settings.checking"));
    try {
      const rel = await fetchLatestRelease();
      if (rel && isNewer(rel.version, state.settings.version)) {
        showReleaseBanner(rel);
        setSettingsMessage(t("update.available", { version: rel.version }));
      } else {
        setSettingsMessage(t("settings.upToDate"));
      }
    } catch (err) {
      setSettingsError(t("settings.updateFailed", { error: errorText(err) }));
    } finally {
      btn.disabled = false;
    }
    return;
  }
  if (!inTauri) {
    setSettingsMessage(t("settings.updateUnavailable"));
    return;
  }
  btn.disabled = true;
  setSettingsMessage(t("settings.checking"));
  try {
    const u = await checkForUpdate();
    if (u) {
      showUpdateBanner(u);
      setSettingsMessage(t("update.available", { version: u.version }));
    } else {
      setSettingsMessage(t("settings.upToDate"));
    }
  } catch (err) {
    setSettingsError(t("settings.updateFailed", { error: errorText(err) }));
  } finally {
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------------------------

// Below 1024px the left panel is a drawer (docs/design.md section 3). While it is open the main column is inert,
// so keyboard focus stays in the drawer; closing gives focus back to the menu button.
let drawerOpen = false;
function setDrawer(open: boolean, refocus = true) {
  if (open === drawerOpen) return;
  drawerOpen = open;
  const panel = $("sidepanel");
  const btn = $("btn-menu");
  panel.classList.toggle("open", open);
  $("drawer-scrim").hidden = !open;
  (document.querySelector(".content") as HTMLElement).inert = open;
  btn.setAttribute("aria-expanded", String(open));
  if (open) {
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", t("nav.label"));
    panel.querySelector<HTMLElement>(".tab.active")?.focus();
  } else {
    panel.removeAttribute("role");
    panel.removeAttribute("aria-modal");
    panel.removeAttribute("aria-label");
    if (refocus) btn.focus();
  }
}

function toggleTagInQuery(tag: string) {
  const token = `#${tag}`;
  const parts = state.query.split(/\s+/).filter(Boolean);
  const idx = parts.findIndex((p) => p.toLowerCase() === token.toLowerCase());
  if (idx >= 0) parts.splice(idx, 1);
  else parts.push(token);
  state.query = parts.join(" ");
  $<HTMLInputElement>("search").value = state.query;
  state.limit = PAGE_SIZE;
  render();
}

function wire() {
  const searchBox = $<HTMLInputElement>("search");
  searchBox.addEventListener("input", () => {
    state.query = searchBox.value;
    state.limit = PAGE_SIZE;
    render();
  });

  const clearBtn = $<HTMLButtonElement>("btn-clear");
  clearBtn.addEventListener("mousedown", (e) => e.preventDefault()); // keep the keyboard open
  clearBtn.addEventListener("click", () => {
    searchBox.value = "";
    state.query = "";
    state.limit = PAGE_SIZE;
    render();
    searchBox.focus();
  });
  $("empty-clear").addEventListener("click", () => clearBtn.click());

  document.querySelectorAll<HTMLElement>(".tab").forEach((tab) =>
    tab.addEventListener("click", () => {
      setDrawer(false);
      state.view = tab.dataset.view as View;
      state.selecting = false; // a selection belongs to one list
      state.limit = PAGE_SIZE;
      render();
    }),
  );
  document.querySelectorAll<HTMLElement>("#format-filter .seg").forEach((b) =>
    b.addEventListener("click", () => {
      state.format = b.dataset.format ?? "";
      state.limit = PAGE_SIZE;
      render();
    }),
  );
  $("view-toggle").addEventListener("click", (e) => {
    const mode = (e.target as HTMLElement).closest<HTMLElement>("[data-view-mode]")?.dataset.viewMode;
    if ((mode !== "grid" && mode !== "list") || mode === state.viewMode) return;
    state.viewMode = mode;
    saveViewMode(mode);
    render();
  });
  $<HTMLSelectElement>("sort").addEventListener("change", (e) => {
    state.sort = (e.target as HTMLSelectElement).value;
    render();
  });

  $("tagbar").addEventListener("click", (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>("[data-tag]");
    if (!chip?.dataset.tag) return;
    setDrawer(false);
    toggleTagInQuery(chip.dataset.tag);
  });
  $("active-tags").addEventListener("click", (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>("[data-tag]");
    if (chip?.dataset.tag) toggleTagInQuery(chip.dataset.tag);
  });
  $("btn-menu").addEventListener("click", () => setDrawer(true));
  $("drawer-scrim").addEventListener("click", () => setDrawer(false));
  // capture phase: Escape closes the drawer before the other Escape handlers (selection, search) see it
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !drawerOpen || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      e.stopPropagation();
      setDrawer(false);
    },
    true,
  );
  // An open ⋮ menu takes Escape before selection mode and the search box do; outside taps, scrolling and resizing close it.
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !rowMenus.current()) return;
      e.preventDefault();
      e.stopPropagation();
      rowMenus.close(true);
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    (e) => {
      const cur = rowMenus.current();
      const target = e.target as Node;
      if (cur && !cur.btn.contains(target) && !cur.menu.contains(target)) rowMenus.close(true);
    },
    true,
  );
  window.addEventListener("scroll", (e) => rowMenus.current() && e.target !== rowMenus.current()?.menu && rowMenus.close(true), true);
  window.addEventListener("resize", () => rowMenus.close(true));
  window.matchMedia("(min-width: 1024px)").addEventListener("change", (e) => {
    if (e.matches) setDrawer(false, false);
  });
  $("list").addEventListener("click", (e) => {
    if (state.selecting) {
      const card = (e.target as HTMLElement).closest<HTMLElement>("article.card");
      if (card?.dataset.id) {
        toggleSelected(Number(card.dataset.id), card);
      }
      return;
    }
    const moreBtn = (e.target as HTMLElement).closest<HTMLButtonElement>(".row-more");
    if (moreBtn) {
      rowMenus.toggle(rowMenuView(moreBtn));
      return;
    }
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!btn) {
      // a tap on the card itself (not on a button, a tag, the menu or selected text) opens the read-only view
      const card = (e.target as HTMLElement).closest<HTMLElement>("article.viewable");
      if (state.view !== "trash" && card?.dataset.id && !(e.target as HTMLElement).closest("a, .chip, .row-menu") && !window.getSelection()?.toString()) void onCardAction("view", Number(card.dataset.id));
      return;
    }
    if (btn.closest(".row-menu")) {
      const id = Number(btn.dataset.id);
      rowMenus.close(true);
      void onCardAction(btn.dataset.act!, id).then(() => refocusRowMenu(id));
      return;
    }
    if (handlePvAction(btn)) return;
    void onCardAction(btn.dataset.act!, Number(btn.dataset.id));
  });
  $("list").addEventListener("keydown", (e) => {
    const target = e.target as HTMLElement;
    const moreBtn = target.closest<HTMLButtonElement>(".row-more");
    if ((moreBtn && rowMenus.buttonKey(rowMenuView(moreBtn), e.key)) || (target.closest(".row-menu") && rowMenus.menuKey(e.key))) {
      e.preventDefault();
      return;
    }
    const g = (e.target as HTMLElement).closest<HTMLElement>("g[data-case]");
    if (g && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openCaseBox(g.dataset.case!);
    }
  });
  let clampTimer = 0;
  window.addEventListener("resize", () => {
    window.clearTimeout(clampTimer);
    clampTimer = window.setTimeout(() => {
      if (state.view === "places") clampCells($("list"));
    }, 150);
  });
  $("btn-more").addEventListener("click", () => {
    state.limit += PAGE_SIZE;
    render();
  });
  $("btn-empty-trash").addEventListener("click", () => void emptyTrash());
  $("btn-select").addEventListener("click", enterSelection);
  $("sel-done").addEventListener("click", exitSelection);
  $("sel-all").addEventListener("change", toggleSelectAll);
  $("sel-export").addEventListener("click", () => void selectionExport());
  $("sel-restore").addEventListener("click", () => void selectionRestore());
  $("sel-delete").addEventListener("click", () => void selectionDelete());

  $("btn-add").addEventListener("click", () => openBookDialog());
  $("empty-add").prepend(plusIcon(), " ");
  $("empty-add").addEventListener("click", () => openBookDialog());
  $("empty-sample").prepend(importIcon(), " ");
  $("empty-sample").addEventListener("click", () => void importSample());
  $("book-form").addEventListener("submit", (e) => void submitBook(e));
  $("book-cancel").addEventListener("click", () => $<HTMLDialogElement>("book-dialog").close());
  for (const id of ["f-title", "f-author"]) {
    $(id).addEventListener("input", () => {
      if (duplicateAcknowledged) setDuplicateWarning(false);
    });
  }
  const titleInput = $<HTMLInputElement>("f-title");
  titleInput.addEventListener("blur", (e) => {
    // not when the window loses focus or the dialog is being cancelled
    if (!document.hasFocus() || (e as FocusEvent).relatedTarget === $("book-cancel")) return;
    if (!viewing && $<HTMLDialogElement>("book-dialog").open && !titleInput.value.trim()) setTitleError(true);
  });
  titleInput.addEventListener("input", () => {
    if (titleInput.value.trim()) setTitleError(false);
  });

  // Close the drawer first so the window gives focus back to the menu button, not to a hidden drawer button.
  const openHelp = () => {
    setDrawer(false);
    $<HTMLDialogElement>("help-dialog").showModal();
  };
  $("btn-help").addEventListener("click", openHelp);
  $("btn-help-drawer").addEventListener("click", openHelp);
  $("help-close").addEventListener("click", () => $<HTMLDialogElement>("help-dialog").close());
  openTutorial = setupTutorial(t);
  $("help-tutorial").addEventListener("click", () => {
    $<HTMLDialogElement>("help-dialog").close();
    openTutorial();
  });

  $("btn-settings").addEventListener("click", () => {
    setDrawer(false);
    void openSettings().catch(fail);
  });
  $("s-close").addEventListener("click", () => $<HTMLDialogElement>("settings-dialog").close());
  $<HTMLSelectElement>("s-language").addEventListener("change", (e) => {
    setLanguagePreference((e.target as HTMLSelectElement).value);
    rebuildLocalizedUi();
  });
  $<HTMLSelectElement>("s-mode").addEventListener("change", (e) => setModePreference((e.target as HTMLSelectElement).value as ModePref));
  $<HTMLSelectElement>("s-palette").addEventListener("change", (e) => setPalette((e.target as HTMLSelectElement).value));
  $<HTMLSelectElement>("s-size").addEventListener("change", (e) => {
    setTextSize((e.target as HTMLSelectElement).value as TextSize);
    fitSearchPlaceholder();
  });
  $("s-change").addEventListener("click", () => {
    void api
      .chooseDataDir(t("settings.folder.pick"))
      .then((r) => (r ? applyRelocation(r) : undefined))
      .catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
  });
  $("s-reset").addEventListener("click", () => {
    void api
      .resetDataDir()
      .then(applyRelocation)
      .catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
  });
  $("s-reveal").addEventListener("click", () => void revealLibraryFolder());
  if (androidFiles()) $("s-save").classList.remove("web-only"); // the app can save to Downloads too
  $("s-save").addEventListener("click", () => {
    void exportCsvMobile("save").catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
  });
  // Settings: "Full backup" and "CSV" are two left-aligned buttons; one at a time expands to the right with its options.
  const xpairs = [["s-xbackup", "s-xbackup-opts"], ["s-xcsv", "s-xcsv-opts"]] as const;
  for (const [btnId, optsId] of xpairs) {
    $(btnId).addEventListener("click", () => {
      const opening = $(optsId).hidden;
      for (const [b, o] of xpairs) {
        const on = opening && o === optsId;
        $(o).hidden = !on;
        $(b).setAttribute("aria-expanded", String(on));
      }
    });
  }
  $("s-export").addEventListener("click", () => {
    if (state.settings?.mobile) {
      void exportCsvMobile().catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
      return;
    }
    void api
      .exportCsv(t("settings.export.pick"))
      .then((path) => path && setSettingsMessage(t("settings.exported", { path })))
      .catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
  });
  $<HTMLInputElement>("s-import-file").addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    void file
      .text()
      .then(importCsvFlow)
      .catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
  });
  $("s-import").addEventListener("click", () => {
    if (state.settings?.mobile) {
      $<HTMLInputElement>("s-import-file").click();
      return;
    }
    void api
      .pickCsv(t("settings.import.pick"))
      .then((text) => (text === null ? undefined : importCsvFlow(text)))
      .catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
  });
  // Prompt for an AI that turns photos of shelves into an importable CSV; the layout option needs bookcases to exist.
  const syncPromptRow = () => {
    $("s-prompt-layout-row").hidden = locCases(state.layout).length === 0;
  };
  $("s-xcsv").addEventListener("click", syncPromptRow);
  $("s-prompt").addEventListener("click", () => {
    syncPromptRow();
    const withLayout = !$("s-prompt-layout-row").hidden && $<HTMLInputElement>("s-prompt-layout").checked;
    const layoutText = withLayout ? layoutForPrompt(state.layout, { tier: t("prompt.tier"), cell: t("prompt.cell"), cells: t("prompt.cells") }) : null;
    void copyText(buildPrompt(t, layoutText), $("settings-dialog")).then((ok) =>
      ok ? setSettingsMessage(t("settings.prompt.copied")) : setSettingsError(t("settings.prompt.failed")),
    );
  });
  const showErr = (err: unknown) => setSettingsError(t("toast.error", { error: errorText(err) }));
  if (androidFiles()) $("s-bsave").classList.remove("web-only");
  $("s-bsave").addEventListener("click", () => {
    void exportCsvMobile("save", { json: true }).catch(showErr);
  });
  $("s-bexport").addEventListener("click", () => {
    if (state.settings?.mobile) {
      void exportCsvMobile("share", { json: true }).catch(showErr);
      return;
    }
    void api
      .exportBackup(t("settings.backup.exportPick"), "mybooksort-backup.json")
      .then((path) => path && setSettingsMessage(t("settings.exported", { path })))
      .catch(showErr);
  });
  $<HTMLInputElement>("s-bimport-file").addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    void file.text().then(importBackupFlow).catch(showErr);
  });
  $("s-bimport").addEventListener("click", () => {
    if (state.settings?.mobile) {
      $<HTMLInputElement>("s-bimport-file").click();
      return;
    }
    void api
      .pickBackup(t("settings.backup.importPick"))
      .then((text) => (text === null ? undefined : importBackupFlow(text)))
      .catch(showErr);
  });
  setupCopyMenu({
    t,
    host: $("book-dialog").querySelector<HTMLElement>(".dialog-body")!,
    active: () => viewing,
    resolve: (target) => {
      // only values marked with data-copy; tags and the format have no copy button.
      // Copy boxes copy on their own and must never get the pop-up "Copy" button.
      if (target.closest(".copy-box")) return null;
      const marked = target.closest<HTMLElement>("[data-copy]");
      return marked?.dataset.copy ? { text: marked.dataset.copy, anchor: marked, instant: !!marked.dataset.instant } : null;
    },
    status: $("bv-copy-status"),
  });
  renderWhere = setupWhere({
    t,
    layout: () => state.layout,
    copiesOf: (uid) => state.allCopies.filter((c) => c.bookUid === uid),
  });
  setupDrag({
    root: $("list"),
    enabled: () => pvArrange && state.view === "places",
    onDrop: (copyUid, target) => {
      if (!target) return;
      void moveCopy(copyUid, target.dataset.drop === "cell" ? { bookcaseUid: target.dataset.case!, cellUid: target.dataset.cell! } : null);
    },
  });
  openPlaceList = setupPlaceList({
    t,
    layout: () => state.layout,
    books: () => new Map(state.books.map((b) => [b.uid, b])),
    updateCopy: (uid, input) => api.updateCopy(uid, input),
    refresh: reload,
    placeLabel: (c) => placeText(state.layout, c.bookcaseUid, c.cellUid, cellLabel) ?? "",
    fail: (err) => fail(err),
  });
  openMoveAll = setupMoveAll({ t, layout: () => state.layout, run: moveAllFrom });
  $("f-floor").addEventListener("change", () => {
    rememberFloor($<HTMLSelectElement>("f-floor").value);
    placeFloorChanged();
  });
  $("f-case").addEventListener("change", () => placeCaseChanged());
  const openLayout = setupLayoutDialog({
    getLayout: () => api.getLayout(),
    saveLayout: (l) => api.saveLayout(l),
    listCopies: () => api.listCopies(),
    t,
    korean: () => currentLanguage().startsWith("ko"),
    confirm: confirmDialog,
    onSaved: () => reload(), // the dialog stays open
    notify: (m) => toast(m),
  });
  openLayoutFn = openLayout;
  $<HTMLInputElement>("s-librarian").addEventListener("change", (e) => {
    const on = (e.target as HTMLInputElement).checked;
    void api
      .setLibrarianMode(on)
      .then(() => {
        state.librarian = on;
      })
      .catch((err) => {
        (e.target as HTMLInputElement).checked = state.librarian;
        setSettingsError(t("toast.error", { error: errorText(err) }));
      });
  });
  $("s-update").addEventListener("click", () => void manualUpdateCheck());

  $("banner-warning-close").addEventListener("click", () => ($("banner-warning").hidden = true));
  $("banner-update-later").addEventListener("click", dismissUpdateBanner);
  $("banner-update-open").addEventListener("click", () => void openReleasePage());
  $("banner-backup-later").addEventListener("click", () => {
    snoozeBackupNudge();
    $("banner-backup").hidden = true;
  });
  $("banner-backup-now").addEventListener("click", () => {
    void exportCsvMobile()
      .then((done) => done && toast(t("backup.done")))
      .catch((err) => fail(err));
  });
  $("banner-install-close").addEventListener("click", () => {
    $("banner-install").hidden = true;
    try {
      sessionStorage.setItem("mybooksort.installHintHidden", "1");
    } catch {
      /* hide for now only */
    }
  });
  const notify = $<HTMLInputElement>("s-notify");
  notify.checked = getNotifyUpdates();
  notify.addEventListener("change", () => setNotifyUpdates(notify.checked));
  $("banner-update-install").addEventListener("click", () => void installUpdate());

  document.addEventListener("keydown", (e) => {
    const mod = e.metaKey || e.ctrlKey;
    const anyDialogOpen = document.querySelector("dialog[open]") !== null;
    if (mod && e.key.toLowerCase() === "n" && !anyDialogOpen) {
      e.preventDefault();
      openBookDialog();
    } else if (mod && e.key.toLowerCase() === "f" && !anyDialogOpen) {
      e.preventDefault();
      searchBox.focus();
      searchBox.select();
    } else if (e.key === "Escape" && state.selecting && !anyDialogOpen && !(document.activeElement === searchBox && searchBox.value)) {
      exitSelection();
    } else if (e.key === "Escape" && document.activeElement === searchBox && searchBox.value) {
      searchBox.value = "";
      state.query = "";
      render();
    }
  });
}

/** Android back button: close the top window, leave selection, go back to the library, and only then (twice) exit. */
function startBackNav() {
  const stack: HTMLDialogElement[] = []; // open windows, the last opened on top
  new MutationObserver((records) => {
    for (const r of records) {
      const d = r.target;
      if (!(d instanceof HTMLDialogElement)) continue;
      const i = stack.indexOf(d);
      if (d.open && i < 0) stack.push(d);
      else if (!d.open && i >= 0) stack.splice(i, 1);
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
  document.querySelectorAll("dialog[open]").forEach((d) => stack.push(d as HTMLDialogElement));
  const deps = {
    state: () => ({ dialogOpen: stack.length > 0, drawerOpen, selecting: state.selecting, view: state.view }),
    closeDrawer: () => setDrawer(false),
    closeTopDialog: () => {
      const d = stack[stack.length - 1];
      // A window with its own "cancel" handling (unsaved changes) gets to ask first.
      if (d && d.dispatchEvent(new Event("cancel", { cancelable: true }))) d.close();
    },
    exitSelection,
    toLibrary: () => {
      state.view = "library";
      state.limit = PAGE_SIZE;
      render();
    },
    hint: () => toast(t("back.again")),
  };
  // In the APK the activity owns the back button and asks us; in a browser the history guard does it.
  const native = typeof (window as unknown as { MybooksortAndroid?: { handlesBack?: unknown } }).MybooksortAndroid?.handlesBack === "function";
  if (native) installNativeBack(deps);
  else installHistoryBack(deps);
}

async function main() {
  installCoverSprite();
  enhanceAllSelects();
  api = await apiPromise;
  rebuildLocalizedUi();
  window.addEventListener("resize", fitSearchPlaceholder);
  void document.fonts?.ready.then(fitSearchPlaceholder);
  // fonts.ready can settle before a lazily started web-font load; refit when any load finishes.
  document.fonts?.addEventListener?.("loadingdone", fitSearchPlaceholder);
  installInputMode();
  wire();
  try {
    state.settings = await api.getSettings();
    document.documentElement.dataset.platform = state.settings.mobile ? "mobile" : "desktop";
    // The browser/PWA build has no release page to point at and no updater: those controls stay hidden.
    if (state.settings.web) {
      document.documentElement.dataset.web = "";
      void registerServiceWorker(showReloadBanner).catch(() => undefined);
      startWebGuards();
    }
    updateWarningBanner();
    await reload();
    if (shouldAutoShowTutorial(state.books.length + state.trashed.length) && !document.querySelector("dialog[open]")) openTutorial();
  } catch (err) {
    fail(err);
  }
  if (/android/i.test(navigator.userAgent)) startBackNav();
  if (inTauri && !state.settings?.mobile) {
    // Silent background check a few seconds after start; failures (offline, no release yet) are ignored.
    window.setTimeout(() => void checkForUpdate().then((u) => u && showUpdateBanner(u)).catch(() => undefined), 4000);
  } else if (state.settings?.mobile && !state.settings.web) {
    // Sideloaded Android build: at most one release lookup a day, silent on failure.
    const current = state.settings.version;
    window.setTimeout(() => void backgroundCheck(current).then((r) => r && showReleaseBanner(r)).catch(() => undefined), 4000);
  }
}

void main();
