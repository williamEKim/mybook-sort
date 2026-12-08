import { bookIcon, closeIcon, importIcon, pinIcon, plusIcon, searchIcon, trashIcon } from "./icons";
import { emptyKind } from "./emptyState";
import { loadViewMode, saveViewMode } from "./viewMode";
import { copyText, setupCopyMenu } from "./copyMenu";
import "./styles.css";
import "./appearance";
import { enhanceAllSelects } from "./select";
import { installInputMode } from "./inputMode";
import { api as apiPromise, inTauri, type Api } from "./api";
import {
  applyStaticTranslations,
  currentLanguage,
  setLanguagePreference,
  t,
} from "./i18n";
import {
  setModePreference,
  setPalette,
  setTextSize,
  type ModePref,
  type TextSize,
} from "./appearance";
import { search, type Hit } from "./search";
import type { Book, BookCopy, Layout, Settings } from "./types";
import { firstCopyByBook, listBookcases, placeSearchText, placeText } from "./places";
import { setupLayoutDialog } from "./layoutDialog";
import { setupPlaceList } from "./placeList";
import { rememberFloor } from "./lastFloor";
import { installHistoryBack, installNativeBack } from "./backNav";
import { setupMoveAll } from "./moveAll";
import { isHiddenTag, isPinned } from "./pin";
import { applyLocTags, isLocTag, layoutForPrompt, locCases } from "./locTag";
import { buildPrompt } from "./llmPrompt";
import { setupWhere } from "./whereDialog";
import { setupTutorial } from "./tutorialDialog";
import { shouldAutoShowTutorial } from "./tutorial";
import { setupDrag } from "./pvDrag";
import { checkForUpdate } from "./updater";
import { registerServiceWorker } from "./pwa";
import { snoozeBackupNudge } from "./backup";
import { backgroundCheck, getNotifyUpdates, setNotifyUpdates } from "./releaseCheck";
import { $, collator, h } from "./dom";
import { confirmDialog, errorText, fail, toast } from "./toast";
import { dismissUpdateBanner, installUpdate, manualUpdateCheck, openReleasePage, showReleaseBanner, showReloadBanner, showUpdateBanner } from "./updateBanner";
import { fitSearchPlaceholder } from "./searchPlaceholder";
import { cellLabel, installCoverSprite, refocusRowMenu, renderCard, renderTile, rowMenus, rowMenuView } from "./bookCards";
import { enterSelection, exitSelection, selectionDelete, selectionExport, selectionRestore, toggleSelectAll, toggleSelected, updateSelectionBar } from "./selectionMode";
import { applyRelocation, openSettings, renderSettings, revealLibraryFolder, setSettingsError, setSettingsMessage, startWebGuards, updateBackupBanner, updateWarningBanner } from "./settingsDialog";
import { androidFiles, exportCsvMobile, importBackupFlow, importCsvFlow, importSample, locReport } from "./importExport";
import { bindBookDialog, emptyTrash, isDuplicateAcknowledged, isViewing, onCardAction, openBookDialog, placeCaseChanged, placeFloorChanged, setDuplicateWarning, setRenderWhere, setTitleError, submitBook } from "./bookDialog";
import { bindPlacesView, clampCells, drawCaseBox, handlePvAction, isArranging, isCaseBoxOpen, moveAllFrom, moveCopy, openCaseBox, renderPlacesView, setOpenLayout, setOpenMoveAll, setOpenPlaceList } from "./placesView";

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
  updateBackupBanner(state);
}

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
  else for (const hit of pinned) box.append(renderCard(state, hit, false));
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
  for (const hit of hits) box.append(renderTile(state, hit, inTrash));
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
    if (isCaseBoxOpen()) drawCaseBox();
    updateSelectionBar(state, hits);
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
      for (const hit of page) frag.append(renderCard(state, hit, inTrash));
    }
    container.append(frag);
    updateSelectionBar(state, hits);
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

let openTutorial: () => void = () => undefined;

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
  updateWarningBanner(state);
  if ($<HTMLDialogElement>("settings-dialog").open) renderSettings(state);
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
        toggleSelected(state, computeHits, Number(card.dataset.id), card);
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
  $("btn-select").addEventListener("click", () => enterSelection(state, render));
  $("sel-done").addEventListener("click", () => exitSelection(state, render));
  $("sel-all").addEventListener("change", () => toggleSelectAll(state, computeHits, render));
  $("sel-export").addEventListener("click", () => void selectionExport(state, api, render, (how, opts) => exportCsvMobile(state, api, how, opts)));
  $("sel-restore").addEventListener("click", () => void selectionRestore(state, api, render, reload));
  $("sel-delete").addEventListener("click", () => void selectionDelete(state, api, render, reload));

  $("btn-add").addEventListener("click", () => openBookDialog());
  $("empty-add").prepend(plusIcon(), " ");
  $("empty-add").addEventListener("click", () => openBookDialog());
  $("empty-sample").prepend(importIcon(), " ");
  $("empty-sample").addEventListener("click", () => void importSample(api, reload));
  $("book-form").addEventListener("submit", (e) => void submitBook(e));
  $("book-cancel").addEventListener("click", () => $<HTMLDialogElement>("book-dialog").close());
  for (const id of ["f-title", "f-author"]) {
    $(id).addEventListener("input", () => {
      if (isDuplicateAcknowledged()) setDuplicateWarning(false);
    });
  }
  const titleInput = $<HTMLInputElement>("f-title");
  titleInput.addEventListener("blur", (e) => {
    // not when the window loses focus or the dialog is being cancelled
    if (!document.hasFocus() || (e as FocusEvent).relatedTarget === $("book-cancel")) return;
    if (!isViewing() && $<HTMLDialogElement>("book-dialog").open && !titleInput.value.trim()) setTitleError(true);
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
    void openSettings(state, api).catch(fail);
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
      .then((r) => (r ? applyRelocation(state, reload, r) : undefined))
      .catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
  });
  $("s-reset").addEventListener("click", () => {
    void api
      .resetDataDir()
      .then((r) => applyRelocation(state, reload, r))
      .catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
  });
  $("s-reveal").addEventListener("click", () => void revealLibraryFolder(state));
  if (androidFiles()) $("s-save").classList.remove("web-only"); // the app can save to Downloads too
  $("s-save").addEventListener("click", () => {
    void exportCsvMobile(state, api, "save").catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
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
      void exportCsvMobile(state, api).catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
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
      .then((text) => importCsvFlow(state, api, reload, text))
      .catch((err) => setSettingsError(t("toast.error", { error: errorText(err) })));
  });
  $("s-import").addEventListener("click", () => {
    if (state.settings?.mobile) {
      $<HTMLInputElement>("s-import-file").click();
      return;
    }
    void api
      .pickCsv(t("settings.import.pick"))
      .then((text) => (text === null ? undefined : importCsvFlow(state, api, reload, text)))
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
    void exportCsvMobile(state, api, "save", { json: true }).catch(showErr);
  });
  $("s-bexport").addEventListener("click", () => {
    if (state.settings?.mobile) {
      void exportCsvMobile(state, api, "share", { json: true }).catch(showErr);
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
    void file.text().then((text) => importBackupFlow(api, reload, text)).catch(showErr);
  });
  $("s-bimport").addEventListener("click", () => {
    if (state.settings?.mobile) {
      $<HTMLInputElement>("s-bimport-file").click();
      return;
    }
    void api
      .pickBackup(t("settings.backup.importPick"))
      .then((text) => (text === null ? undefined : importBackupFlow(api, reload, text)))
      .catch(showErr);
  });
  setupCopyMenu({
    t,
    host: $("book-dialog").querySelector<HTMLElement>(".dialog-body")!,
    active: () => isViewing(),
    resolve: (target) => {
      // only values marked with data-copy; tags and the format have no copy button.
      // Copy boxes copy on their own and must never get the pop-up "Copy" button.
      if (target.closest(".copy-box")) return null;
      const marked = target.closest<HTMLElement>("[data-copy]");
      return marked?.dataset.copy ? { text: marked.dataset.copy, anchor: marked, instant: !!marked.dataset.instant } : null;
    },
    status: $("bv-copy-status"),
  });
  setRenderWhere(setupWhere({
    t,
    layout: () => state.layout,
    copiesOf: (uid) => state.allCopies.filter((c) => c.bookUid === uid),
  }));
  setupDrag({
    root: $("list"),
    enabled: () => isArranging() && state.view === "places",
    onDrop: (copyUid, target) => {
      if (!target) return;
      void moveCopy(copyUid, target.dataset.drop === "cell" ? { bookcaseUid: target.dataset.case!, cellUid: target.dataset.cell! } : null);
    },
  });
  setOpenPlaceList(setupPlaceList({
    t,
    layout: () => state.layout,
    books: () => new Map(state.books.map((b) => [b.uid, b])),
    updateCopy: (uid, input) => api.updateCopy(uid, input),
    refresh: reload,
    placeLabel: (c) => placeText(state.layout, c.bookcaseUid, c.cellUid, cellLabel) ?? "",
    fail: (err) => fail(err),
  }));
  setOpenMoveAll(setupMoveAll({ t, layout: () => state.layout, run: moveAllFrom }));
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
  setOpenLayout(openLayout);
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
  $("s-update").addEventListener("click", () => void manualUpdateCheck(state, setSettingsMessage, setSettingsError));

  $("banner-warning-close").addEventListener("click", () => ($("banner-warning").hidden = true));
  $("banner-update-later").addEventListener("click", dismissUpdateBanner);
  $("banner-update-open").addEventListener("click", () => void openReleasePage());
  $("banner-backup-later").addEventListener("click", () => {
    snoozeBackupNudge();
    $("banner-backup").hidden = true;
  });
  $("banner-backup-now").addEventListener("click", () => {
    void exportCsvMobile(state, api)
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
      exitSelection(state, render);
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
    exitSelection: () => exitSelection(state, render),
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
  bindBookDialog({ state, api, reload });
  bindPlacesView({ state, api, render, reload });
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
      startWebGuards(state);
    }
    updateWarningBanner(state);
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
