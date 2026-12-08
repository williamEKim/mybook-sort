// The add/edit and read-only book dialog (tag input, place picker, view mode) and the card actions (moved out of main.ts unchanged).

import type { Api } from "./api";
import { bookViewFields } from "./bookView";
import { cellLabel } from "./bookCards";
import { createCopyEditor, type CopyEditor } from "./copyEditor";
import { makeCopyBox } from "./copyMenu";
import { $, collator, h } from "./dom";
import { t } from "./i18n";
import { closeIcon } from "./icons";
import { preferredFloor } from "./lastFloor";
import { dedupeKey } from "./library";
import { isHiddenTag, isPinned, withPin } from "./pin";
import { cellOptions, listBookcases } from "./places";
import { confirmDialog, fail, toast } from "./toast";
import type { Book, BookCopy, BookInput, Layout } from "./types";

/** The part of main.ts's `state` the book dialog and the card actions read (main passes its own state object). */
export interface BookDialogState {
  books: Book[];
  trashed: Book[];
  layout: Layout;
  copies: Map<string, BookCopy>;
  copiesByBook: Map<string, BookCopy[]>;
  librarian: boolean;
}

/** What main.ts hands over once `api` is ready (before the first render and before wire()). */
export interface BookDialogDeps {
  state: BookDialogState;
  api: Api;
  reload: () => Promise<void>;
}

let state: BookDialogState;
let api: Api;
let reload: () => Promise<void>;

export function bindBookDialog(deps: BookDialogDeps) {
  state = deps.state;
  api = deps.api;
  reload = deps.reload;
}

/** True while the dialog shows the read-only view (wire reads it for the copy menu and the title check). */
export function isViewing(): boolean {
  return viewing;
}

export function isDuplicateAcknowledged(): boolean {
  return duplicateAcknowledged;
}

/** wire() sets up the place view of the read-only view and hands it over here. */
export function setRenderWhere(fn: (body: HTMLElement, book: Book) => boolean) {
  renderWhere = fn;
}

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

export function setDuplicateWarning(show: boolean) {
  duplicateAcknowledged = show;
  $("dup-warning").hidden = !show;
  $("book-save").textContent = t(show ? "action.saveAnyway" : "action.save");
}

/** The title is the only required field; its message shows after leaving it empty or trying to save. */
export function setTitleError(show: boolean) {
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

export function placeFloorChanged(bookcaseUid = "", cellUid = "") {
  const floorId = $<HTMLSelectElement>("f-floor").value;
  const cases = listBookcases(state.layout).filter((b) => b.floorId === floorId);
  fillOptions($<HTMLSelectElement>("f-case"), cases.map((b) => ({ value: b.uid, text: b.label })), t("place.none"), bookcaseUid);
  placeCaseChanged(cellUid);
}

export function placeCaseChanged(cellUid = "") {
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

export function openBookDialog(book?: Book, view = false) {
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

export async function submitBook(e: Event) {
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
  const key = dedupeKey(input.title, input.author);
  const isDuplicate = state.books.some((b) => b.id !== editing?.id && dedupeKey(b.title, b.author) === key);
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

export async function onCardAction(act: string, id: number) {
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

export async function emptyTrash() {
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
