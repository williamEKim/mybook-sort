import { preferredFloor, rememberFloor } from "./lastFloor";
import { cellOptions, listBookcases } from "./places";
import type { BookCopy, CopyInput, Layout } from "./types";

// Librarian mode: a book can have several copies, each with its own place and note. This is the list of copy
// rows inside the book dialog. It only edits rows in memory; `apply` writes the difference after the book is saved.

export interface CopyEditorDeps {
  t(key: string, vars?: Record<string, string | number>): string;
  layout(): Layout;
  listCopies(): Promise<BookCopy[]>;
  addCopy(bookUid: string): Promise<BookCopy>;
  updateCopy(uid: string, input: CopyInput): Promise<unknown>;
  deleteCopy(uid: string): Promise<void>;
  confirm(message: string, okLabel: string): Promise<boolean>;
  /** Place to start a new row at (the place used last). */
  lastPlace(): { bookcaseUid: string; cellUid: string } | null;
}

interface Row {
  uid: string | null; // null = a copy that does not exist yet
  bookcaseUid: string;
  cellUid: string;
  note: string;
}

export interface CopyEditor {
  /** Shows the given copies (none = one empty row, for a new book). */
  load(copies: BookCopy[], useLastPlace: boolean): void;
  /** Writes the rows: updates changed copies, adds new ones and deletes the ones removed. Returns the place saved last, if any. */
  apply(bookUid: string): Promise<{ bookcaseUid: string; cellUid: string } | null>;
}

export function createCopyEditor(host: HTMLElement, deps: CopyEditorDeps): CopyEditor {
  const { t } = deps;
  let rows: Row[] = [];
  let original: BookCopy[] = [];

  const opt = (value: string, text: string) => Object.assign(document.createElement("option"), { value, textContent: text });
  const none = () => opt("", t("place.none"));
  const cellText = (tier: number, cell: number) => t("place.cell", { tier, cell });

  function fillSelect(sel: HTMLSelectElement, items: { value: string; text: string }[], value: string) {
    sel.replaceChildren(none(), ...items.map((i) => opt(i.value, i.text)));
    sel.value = items.some((i) => i.value === value) ? value : "";
  }

  function draw() {
    host.replaceChildren();
    const bookcases = listBookcases(deps.layout());
    const floors = [...new Map(bookcases.map((b) => [b.floorId, b.floorName])).entries()].map(([value, text]) => ({ value, text }));
    const legend = document.createElement("legend");
    legend.textContent = t("copies.legend");
    host.append(legend);
    rows.forEach((row, i) => {
      const box = document.createElement("div");
      box.className = "copy-row";
      const head = document.createElement("div");
      head.className = "copy-head";
      const title = document.createElement("strong");
      title.textContent = t("copies.n", { n: i + 1 });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "small danger";
      remove.textContent = t("copies.remove");
      remove.disabled = rows.length === 1;
      remove.addEventListener("click", async () => {
        if (row.cellUid && !(await deps.confirm(t("copies.confirmRemove", { n: i + 1 }), t("copies.remove")))) return;
        rows.splice(i, 1);
        draw();
      });
      head.append(title, remove);

      const floorSel = document.createElement("select");
      const caseSel = document.createElement("select");
      const cellSel = document.createElement("select");
      const bc = bookcases.find((b) => b.uid === row.bookcaseUid);
      fillSelect(floorSel, floors, bc?.floorId ?? preferredFloor(floors.map((f) => f.value)));
      const pickCases = () => {
        fillSelect(caseSel, bookcases.filter((b) => b.floorId === floorSel.value).map((b) => ({ value: b.uid, text: b.label })), row.bookcaseUid);
        pickCells();
      };
      const pickCells = () => {
        const cur = bookcases.find((b) => b.uid === caseSel.value);
        fillSelect(cellSel, cur ? cellOptions(cur.template).map((c) => ({ value: c.id, text: cellText(c.tier, c.cell) })) : [], row.cellUid);
        cellSel.disabled = !cur;
        row.bookcaseUid = cellSel.value ? caseSel.value : "";
        row.cellUid = cellSel.value;
      };
      floorSel.addEventListener("change", () => {
        rememberFloor(floorSel.value);
        row.bookcaseUid = "";
        row.cellUid = "";
        pickCases();
      });
      caseSel.addEventListener("change", () => {
        row.cellUid = "";
        pickCells();
      });
      cellSel.addEventListener("change", () => {
        row.cellUid = cellSel.value;
        row.bookcaseUid = cellSel.value ? caseSel.value : "";
      });
      pickCases();

      const note = document.createElement("input");
      note.maxLength = 500;
      note.autocomplete = "off";
      note.placeholder = t("place.note");
      note.value = row.note;
      note.addEventListener("input", () => (row.note = note.value));

      const grid = document.createElement("div");
      grid.className = "place-row";
      grid.append(floorSel, caseSel, cellSel);
      box.append(head, grid, note);
      host.append(box);
    });
    const add = document.createElement("button");
    add.type = "button";
    add.className = "small";
    add.textContent = t("copies.add");
    add.addEventListener("click", () => {
      const last = deps.lastPlace();
      rows.push({ uid: null, bookcaseUid: "", cellUid: "", note: "", ...(last && listBookcases(deps.layout()).some((b) => b.uid === last.bookcaseUid) ? last : {}) });
      draw();
    });
    host.append(add);
  }

  return {
    load(copies, useLastPlace) {
      original = copies;
      const last = useLastPlace ? deps.lastPlace() : null;
      rows = copies.length
        ? copies.map((c) => ({ uid: c.uid, bookcaseUid: c.bookcaseUid ?? "", cellUid: c.cellUid ?? "", note: c.note }))
        : [{ uid: null, bookcaseUid: last?.bookcaseUid ?? "", cellUid: last?.cellUid ?? "", note: "" }];
      draw();
    },
    async apply(bookUid) {
      const existing = (await deps.listCopies()).filter((c) => c.bookUid === bookUid);
      const byUid = new Map(existing.map((c) => [c.uid, c]));
      const used = new Set(rows.map((r) => r.uid).filter((u): u is string => !!u));
      const spare = existing.filter((c) => !used.has(c.uid) && !original.some((o) => o.uid === c.uid)); // e.g. the copy a new book starts with
      let saved: { bookcaseUid: string; cellUid: string } | null = null;
      for (const row of rows) {
        let uid = row.uid;
        if (!uid) uid = spare.shift()?.uid ?? (await deps.addCopy(bookUid)).uid;
        used.add(uid);
        const before = byUid.get(uid);
        const next = { bookcaseUid: row.cellUid ? row.bookcaseUid : null, cellUid: row.cellUid || null, note: row.note.trim() };
        if (!before || before.bookcaseUid !== next.bookcaseUid || before.cellUid !== next.cellUid || before.note !== next.note) await deps.updateCopy(uid, next);
        if (next.cellUid) saved = { bookcaseUid: next.bookcaseUid!, cellUid: next.cellUid };
      }
      // copies the user removed from the list
      for (const c of existing) if (!used.has(c.uid) && original.some((o) => o.uid === c.uid)) await deps.deleteCopy(c.uid);
      return saved;
    },
  };
}
