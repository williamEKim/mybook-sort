import { preferredFloor, rememberFloor } from "./lastFloor";
import { cellOptions, listBookcases } from "./places";
import { search } from "./search";
import type { Book, BookCopy, CopyInput, Layout } from "./types";

// "Books here" window: lists the copies of one cell (or all that have no place), lets the user filter them,
// tick some and move them to another cell, or take them off their place. Used by the Places view.

export interface PlaceListDeps {
  t(key: string, vars?: Record<string, string | number>): string;
  layout(): Layout;
  /** Live books by uid (not trashed). */
  books(): Map<string, Book>;
  updateCopy(uid: string, input: CopyInput): Promise<unknown>;
  /** Re-reads the data and redraws the page behind; the window then asks `source` again. */
  refresh(): Promise<void>;
  /** Where a copy stands, as text ("1F · Living room · Tier 2, cell 1"); empty when it has no place. */
  placeLabel(copy: BookCopy): string;
  fail(err: unknown): void;
}

export interface PlaceListRequest {
  title: string;
  /** Current copies to show; called again after every move. */
  source(): BookCopy[];
  /** Offer "Remove place" (only for copies that have one). */
  canClear: boolean;
  /** Show the format and place filters and each book's place (the "all books" window). */
  filters?: boolean;
  /** Format the window's own filter starts on ("" = all formats). */
  initialFormat?: string;
  /** A line under the title, e.g. which filter limits the list. */
  note?: string;
}

const MAX_ROWS = 500;
const FORMATS = ["physical", "ebook", "edoc"] as const;

export function setupPlaceList(deps: PlaceListDeps): (req: PlaceListRequest) => void {
  const { t } = deps;
  const dlg = document.createElement("dialog");
  dlg.id = "placelist-dialog";
  dlg.innerHTML = `
    <div class="dialog-body">
      <h2 id="pl-title"></h2>
      <p id="pl-note" class="hint" hidden></p>
      <input id="pl-filter" type="search" autocomplete="off" />
      <div class="pl-filters" id="pl-filters">
        <select id="pl-format"></select>
        <select id="pl-placed"></select>
      </div>
      <label class="switch-row"><input id="pl-all" type="checkbox" /><span id="pl-all-text"></span></label>
      <div id="pl-list" class="pl-list"></div>
      <p id="pl-more" class="hint" hidden></p>
      <p id="pl-msg" class="hint ok" role="status"></p>
      <fieldset class="place-field">
        <legend id="pl-moveto"></legend>
        <div class="place-row">
          <select id="pl-floor"></select><select id="pl-case"></select><select id="pl-cell"></select>
        </div>
      </fieldset>
    </div>
    <div class="dialog-actions">
      <button type="button" id="pl-clear" class="danger"></button>
      <button type="button" id="pl-move" class="primary"></button>
      <button type="button" id="pl-close"></button>
    </div>`;
  document.body.append(dlg);
  const q = <E extends HTMLElement>(sel: string) => dlg.querySelector(sel) as E;
  const filter = q<HTMLInputElement>("#pl-filter");
  const all = q<HTMLInputElement>("#pl-all");
  const formatSel = q<HTMLSelectElement>("#pl-format");
  const placedSel = q<HTMLSelectElement>("#pl-placed");
  const floorSel = q<HTMLSelectElement>("#pl-floor");
  const caseSel = q<HTMLSelectElement>("#pl-case");
  const cellSel = q<HTMLSelectElement>("#pl-cell");

  let req: PlaceListRequest | null = null;
  let rows: { copy: BookCopy; book: Book }[] = [];
  let shown: string[] = []; // copy uids currently listed (after filter)
  const ticked = new Set<string>();
  const cellText = (tier: number, cell: number) => t("place.cell", { tier, cell });

  function fill(sel: HTMLSelectElement, items: { value: string; text: string }[], value = "") {
    sel.replaceChildren(...[{ value: "", text: t("place.none") }, ...items].map((i) => Object.assign(document.createElement("option"), { value: i.value, textContent: i.text })));
    sel.value = items.some((i) => i.value === value) ? value : "";
  }
  function pickFloor() {
    const cases = listBookcases(deps.layout()).filter((b) => b.floorId === floorSel.value);
    fill(caseSel, cases.map((b) => ({ value: b.uid, text: b.label })));
    pickCase();
  }
  function pickCase() {
    const bc = listBookcases(deps.layout()).find((b) => b.uid === caseSel.value);
    fill(cellSel, bc ? cellOptions(bc.template).map((c) => ({ value: c.id, text: cellText(c.tier, c.cell) })) : []);
    cellSel.disabled = !bc;
    syncButtons();
  }
  function syncButtons() {
    q<HTMLButtonElement>("#pl-move").disabled = !ticked.size || !cellSel.value;
    q<HTMLButtonElement>("#pl-clear").disabled = !ticked.size;
    all.checked = shown.length > 0 && shown.every((u) => ticked.has(u));
    all.indeterminate = !all.checked && shown.some((u) => ticked.has(u)); // some, not all, of the listed books are ticked
    q("#pl-all-text").textContent = ticked.size ? t("pvList.selected", { n: ticked.size }) : t("pvList.selectAll");
  }

  function draw() {
    if (!req) return;
    const books = deps.books();
    rows = req
      .source()
      .map((copy) => ({ copy, book: books.get(copy.bookUid) }))
      .filter((r): r is { copy: BookCopy; book: Book } => !!r.book)
      .sort((a, b) => a.book.title.localeCompare(b.book.title));
    const alive = new Set(rows.map((r) => r.copy.uid));
    for (const u of [...ticked]) if (!alive.has(u)) ticked.delete(u);
    const f = filter.value.trim();
    // The same forgiving search as the library: ignores case, spacing and small typos; best matches first.
    const scores = new Map<string, number>();
    if (f) for (const h of search(rows.map((r) => r.book), f)) scores.set(h.book.uid, h.score);
    const fmt = req.filters ? formatSel.value : "";
    const placed = req.filters ? placedSel.value : "";
    const matching = rows.filter(
      (r) =>
        (!f || scores.has(r.book.uid)) &&
        (!fmt || r.book.format === fmt) &&
        (!placed || (placed === "none") === !r.copy.cellUid),
    );
    if (f) matching.sort((a, b) => (scores.get(b.book.uid) ?? 0) - (scores.get(a.book.uid) ?? 0));
    const visible = matching.slice(0, MAX_ROWS);
    shown = visible.map((r) => r.copy.uid);
    q("#pl-title").textContent = `${req.title} (${rows.length})`;
    const list = q("#pl-list");
    list.replaceChildren();
    if (!rows.length) list.textContent = t("pvList.none");
    else if (!matching.length) list.textContent = t("pvList.noMatch");
    for (const r of visible) {
      const box = Object.assign(document.createElement("input"), { type: "checkbox", checked: ticked.has(r.copy.uid) });
      box.dataset.uid = r.copy.uid;
      const name = document.createElement("span");
      name.className = "pl-name";
      name.textContent = r.book.title;
      const by = document.createElement("span");
      by.className = "pl-by";
      by.textContent = r.book.author;
      const text = document.createElement("span");
      text.className = "pl-text";
      text.append(name, by);
      if (req.filters) {
        const where = document.createElement("span");
        where.className = "pl-where";
        where.textContent = deps.placeLabel(r.copy) || t("pvList.placeNone");
        text.append(where);
      }
      const row = document.createElement("label");
      row.className = "pl-row";
      row.append(box, text);
      list.append(row);
    }
    const more = q("#pl-more");
    more.hidden = matching.length <= MAX_ROWS;
    more.textContent = t("pvList.limited", { n: MAX_ROWS });
    q("#pl-clear").hidden = !req.canClear;
    syncButtons();
  }

  q("#pl-list").addEventListener("change", (e) => {
    const box = e.target as HTMLInputElement;
    if (!box.dataset.uid) return;
    if (box.checked) ticked.add(box.dataset.uid);
    else ticked.delete(box.dataset.uid);
    syncButtons();
  });
  all.addEventListener("change", () => {
    for (const u of shown) {
      if (all.checked) ticked.add(u);
      else ticked.delete(u);
    }
    draw();
  });
  filter.addEventListener("input", draw);
  formatSel.addEventListener("change", draw);
  placedSel.addEventListener("change", draw);
  floorSel.addEventListener("change", () => {
    rememberFloor(floorSel.value);
    pickFloor();
  });
  caseSel.addEventListener("change", pickCase);
  cellSel.addEventListener("change", syncButtons);

  async function apply(target: { bookcaseUid: string; cellUid: string } | null) {
    const chosen = rows.filter((r) => ticked.has(r.copy.uid));
    try {
      for (const r of chosen) {
        await deps.updateCopy(r.copy.uid, { bookcaseUid: target?.bookcaseUid ?? null, cellUid: target?.cellUid ?? null, note: r.copy.note });
      }
      ticked.clear();
      await deps.refresh();
      draw();
      q("#pl-msg").textContent = t(target ? "pvList.moved" : "pvList.cleared", { n: chosen.length }); // inside the window: a banner would sit behind it
    } catch (err) {
      deps.fail(err);
    }
  }
  q("#pl-move").addEventListener("click", () => void apply({ bookcaseUid: caseSel.value, cellUid: cellSel.value }));
  q("#pl-clear").addEventListener("click", () => void apply(null));
  q("#pl-close").addEventListener("click", () => dlg.close());

  return (request) => {
    req = request;
    ticked.clear();
    q("#pl-msg").textContent = "";
    filter.value = "";
    q("#pl-filters").hidden = !request.filters;
    const opt = (value: string, text: string) => Object.assign(document.createElement("option"), { value, textContent: text });
    formatSel.replaceChildren(opt("", t("pvList.formatAll")), ...FORMATS.map((f) => opt(f, t(`format.${f}`))));
    formatSel.value = FORMATS.some((f) => f === request.initialFormat) ? request.initialFormat! : "";
    const note = q("#pl-note");
    note.textContent = request.note ?? "";
    note.hidden = !request.note;
    placedSel.replaceChildren(opt("", t("pvList.placeAll")), opt("some", t("pvList.placeSome")), opt("none", t("pvList.placeNone")));
    filter.placeholder = t("pvList.filter");
    q("#pl-moveto").textContent = t("pvList.moveTo");
    q("#pl-move").textContent = t("pvList.move");
    q("#pl-clear").textContent = t("pvList.clear");
    q("#pl-close").textContent = t("action.close");
    const floors = [...new Map(listBookcases(deps.layout()).map((b) => [b.floorId, b.floorName])).entries()].map(([value, text]) => ({ value, text }));
    fill(floorSel, floors, preferredFloor(floors.map((f) => f.value)));
    pickFloor();
    draw();
    dlg.showModal();
  };
}
