// @vitest-environment happy-dom
// Characterization of the add/edit and book view dialog in src/bookDialog.ts (openBookDialog, setViewing, renderBookView,
// submitBook, tag input, title error, duplicate warning, place picker). Not covered: focus trapping, Escape and the
// scroll reset (happy-dom has no top layer, no Escape-to-cancel and no layout).
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Api } from "../src/api";
import type { Layout } from "../src/types";
import { book, click, el, launch, settle, teardown, text, warmUp } from "./helpers/app";

beforeAll(warmUp);
afterEach(teardown);

const LIST = { "mybooksort.viewMode": "list" };
const dlg = () => el<HTMLDialogElement>("book-dialog");
const value = (id: string) => el<HTMLInputElement>(id).value;
const more = (id: number) => el(`row-more-${id}`);
const menuItem = (id: number, act: string) => el(`row-menu-${id}`).querySelector<HTMLElement>(`[data-act="${act}"]`)!;
const chips = () => [...el("f-tags").querySelectorAll<HTMLElement>(".chip")].map((c) => c.dataset.tag);
const options = (id: string) => [...el<HTMLSelectElement>(id).options].map((o) => [o.value, o.textContent]);

async function submit() {
  el<HTMLFormElement>("book-form").requestSubmit();
  await settle();
}
function type(id: string, v: string) {
  const input = el<HTMLInputElement>(id);
  input.value = v;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** One floor "Ground" with bookcase "A" of two tiers: top tier cells c1, c2; bottom tier cell c3 (numbered bottom-up). */
const LAYOUT: Layout = {
  templates: [{ id: "t1", name: "Shelf", numbering: "bottom-up", tiers: [{ id: "r1", cells: [{ id: "c1" }, { id: "c2" }] }, { id: "r2", cells: [{ id: "c3" }] }] }],
  floors: [{ id: "f1", name: "Ground", cols: 12, rows: 14, items: [{ id: "b1", label: "A", x: 0, y: 0, w: 2, h: 1, rot: 0, templateId: "t1" }] }],
};

describe("add", () => {
  it("opens an empty form, focused on the title", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("Old", "", { tags: ["zeta", "alpha", "status:pinned"] }))) });
    await click(el("btn-add"));
    expect(dlg().open).toBe(true);
    expect(dlg().classList.contains("viewing")).toBe(false);
    expect(dlg().getAttribute("aria-labelledby")).toBe("book-dialog-title");
    expect(el("book-dialog-title").textContent).toBe(text("dialog.add"));
    for (const id of ["f-title", "f-author", "f-publisher", "f-desc", "f-format"]) expect(value(id)).toBe("");
    expect(chips()).toEqual([]);
    expect(el("book-view").hidden).toBe(true);
    expect(el("book-fields").hidden).toBe(false);
    expect(el("book-save").textContent).toBe(text("action.save"));
    expect(el("book-cancel").textContent).toBe(text("action.cancel"));
    expect(el("dup-warning").hidden).toBe(true);
    expect(el("f-title-error").textContent).toBe("");
    expect(document.activeElement).toBe(el("f-title"));
    // tag suggestions: every visible tag of the library, sorted, hidden tags left out
    expect([...el("tag-options").children].map((o) => o.getAttribute("value"))).toEqual(["alpha", "zeta"]);
    // no layout: the picker is hidden and a hint shows instead
    expect(el("f-place").hidden).toBe(true);
    expect(el("f-place-empty").hidden).toBe(false);
  });

  it("saving adds the book, closes the dialog and says so", async () => {
    await launch({ storage: LIST });
    await click(el("btn-add"));
    type("f-title", "  New one ");
    type("f-author", "Kim");
    await submit();
    expect(dlg().open).toBe(false);
    expect(el("count-library").textContent).toBe("1");
    expect(el("row-title-1").textContent).toBe("New one");
    expect(el("toast").textContent).toBe(text("toast.added", { title: "New one" }));
  });

  it("an empty title shows the error and keeps the dialog open; typing clears it", async () => {
    await launch({ storage: LIST });
    await click(el("btn-add"));
    type("f-title", "   ");
    await submit();
    expect(dlg().open).toBe(true);
    expect(el("f-title-error").textContent).toBe(text("form.titleRequired"));
    expect(el("f-title").getAttribute("aria-invalid")).toBe("true");
    expect(el("count-library").textContent).toBe("0");
    type("f-title", "x");
    expect(el("f-title-error").textContent).toBe("");
    expect(el("f-title").hasAttribute("aria-invalid")).toBe(false);
  });

  it("Cancel closes without saving", async () => {
    await launch({ storage: LIST });
    await click(el("btn-add"));
    type("f-title", "Never");
    await click(el("book-cancel"));
    expect(dlg().open).toBe(false);
    expect(el("count-library").textContent).toBe("0");
  });
});

describe("duplicate warning", () => {
  const seed = async (api: Api) => void (await api.addBook(book("Dune", "Herbert")));

  it("same title and author (case and spaces ignored): warn first, save on the second try", async () => {
    await launch({ storage: LIST, seed });
    await click(el("btn-add"));
    type("f-title", " dune ");
    type("f-author", "HERBERT");
    await submit();
    expect(dlg().open).toBe(true);
    expect(el("dup-warning").hidden).toBe(false);
    expect(el("dup-warning").textContent).toBe(text("form.duplicate"));
    expect(el("book-save").textContent).toBe(text("action.saveAnyway"));
    expect(el("count-library").textContent).toBe("1");
    await submit();
    expect(dlg().open).toBe(false);
    expect(el("count-library").textContent).toBe("2");
  });

  it("editing the title or author after the warning withdraws it", async () => {
    await launch({ storage: LIST, seed });
    await click(el("btn-add"));
    type("f-title", "Dune");
    type("f-author", "Herbert");
    await submit();
    type("f-author", "Herbert F.");
    expect(el("dup-warning").hidden).toBe(true);
    expect(el("book-save").textContent).toBe(text("action.save"));
  });

  it("editing a book does not warn about itself", async () => {
    await launch({ storage: LIST, seed });
    await click(more(1));
    await click(menuItem(1, "edit"));
    await submit();
    expect(dlg().open).toBe(false);
    expect(el("dup-warning").hidden).toBe(true);
    expect(el("toast").textContent).toBe(text("toast.saved", { title: "Dune" }));
  });
});

describe("book view", () => {
  const full = async (api: Api) =>
    void (await api.addBook(book("Dune", "Herbert", { publisher: "Chilton", description: "Desert planet.", format: "physical", tags: ["sf", "status:pinned"] })));

  it("shows the fields read-only, hidden tags included", async () => {
    await launch({ storage: LIST, seed: full });
    await click(el("row-title-1"));
    expect(dlg().open).toBe(true);
    expect(dlg().classList.contains("viewing")).toBe(true);
    expect(dlg().getAttribute("aria-labelledby")).toBe("bv-title-text");
    expect(el("book-view").hidden).toBe(false);
    expect(el("book-fields").hidden).toBe(true);
    expect(el("bv-format").hidden).toBe(false);
    expect(el("bv-format").textContent).toBe(text("format.physical"));
    const titleBox = el("book-dialog-title").querySelector<HTMLElement>(".copy-box")!;
    expect(titleBox.getAttribute("role")).toBe("button");
    expect(titleBox.getAttribute("aria-label")).toBe(`${text("copy.button")}: ${text("form.title")}`);
    expect(el("bv-title-text").textContent).toBe("Dune");
    expect(el("bv-author-text").textContent).toBe("Herbert");
    expect(el("bv-publisher-row").hidden).toBe(false);
    expect(el("bv-publisher-text").textContent).toBe("Chilton");
    expect(el("bv-desc-row").hidden).toBe(false);
    expect(el("bv-desc-text").textContent).toBe("Desert planet.");
    expect(el("bv-tags-row").hidden).toBe(false);
    expect([...el("bv-tags").children].map((c) => c.textContent)).toEqual(["#sf", "#status:pinned"]);
    expect(el("bv-where-row").hidden).toBe(true);
    expect(el("book-save").textContent).toBe(text("action.edit"));
    expect(el("book-cancel").textContent).toBe(text("action.close"));
  });

  it("leaves out empty rows and names a blank author as unknown", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("Bare"))) });
    await click(el("row-title-1"));
    expect(el("bv-format").hidden).toBe(true);
    expect(el("bv-author").querySelector(".bv-unknown")!.textContent).toBe(text("author.unknown"));
    expect(el("bv-publisher-row").hidden).toBe(true);
    expect(el("bv-desc-row").hidden).toBe(true);
    expect(el("bv-tags-row").hidden).toBe(true);
  });

  it("Edit switches the same dialog to the filled form, hidden tags kept as chips", async () => {
    await launch({ storage: LIST, seed: full });
    await click(el("row-title-1"));
    await submit();
    expect(dlg().open).toBe(true);
    expect(dlg().classList.contains("viewing")).toBe(false);
    expect(dlg().getAttribute("aria-labelledby")).toBe("book-dialog-title");
    expect(el("book-dialog-title").textContent).toBe(text("dialog.edit"));
    expect(el("book-view").hidden).toBe(true);
    expect(el("book-fields").hidden).toBe(false);
    expect(el("bv-format").hidden).toBe(true);
    expect(value("f-title")).toBe("Dune");
    expect(value("f-publisher")).toBe("Chilton");
    expect(value("f-format")).toBe("physical");
    expect(chips()).toEqual(["sf", "status:pinned"]);
    expect(el("book-save").textContent).toBe(text("action.save"));
    expect(el("book-cancel").textContent).toBe(text("action.cancel"));
  });
});

describe("tag input", () => {
  it("typing commas or spaces turns finished words into chips, the last word stays in the box", async () => {
    await launch({ storage: LIST });
    await click(el("btn-add"));
    type("f-tags-input", "#red, blue green");
    expect(chips()).toEqual(["red", "blue"]);
    expect(value("f-tags-input")).toBe("green");
    type("f-tags-input", "RED ");
    expect(chips()).toEqual(["red", "blue"]);
    expect(value("f-tags-input")).toBe("");
  });

  it("saving keeps the unfinished word as a tag", async () => {
    await launch({ storage: LIST });
    await click(el("btn-add"));
    type("f-title", "T");
    type("f-tags-input", "red gre");
    await submit();
    await click(el("row-title-1"));
    expect([...el("bv-tags").children].map((c) => c.textContent)).toEqual(["#red", "#gre"]);
  });

  it("a chip's remove button drops that tag", async () => {
    await launch({ storage: LIST });
    await click(el("btn-add"));
    type("f-tags-input", "a b c ");
    const b = el("f-tags").querySelector<HTMLElement>('.chip[data-tag="b"] button')!;
    expect(b.getAttribute("aria-label")).toBe(`${text("action.delete")} #b`);
    b.click();
    expect(chips()).toEqual(["a", "c"]);
  });
});

describe("place picker", () => {
  const placed = async (api: Api) => {
    await api.saveLayout(LAYOUT);
    const b = await api.addBook(book("Placed"));
    const copy = (await api.listCopies()).find((c) => c.bookUid === b.uid)!;
    await api.updateCopy(copy.uid, { bookcaseUid: "b1", cellUid: "c3", note: "behind" });
  };

  it("edit: shows floor, bookcase and cell of the book's copy, and its note", async () => {
    await launch({ storage: LIST, seed: placed });
    await click(more(1));
    await click(menuItem(1, "edit"));
    expect(el("f-place").hidden).toBe(false);
    expect(el("f-place-empty").hidden).toBe(true);
    expect(el("f-copies").hidden).toBe(true);
    expect(options("f-floor")).toEqual([["", text("place.none")], ["f1", "Ground"]]);
    expect(value("f-floor")).toBe("f1");
    expect(options("f-case")).toEqual([["", text("place.none")], ["b1", "A"]]);
    expect(value("f-case")).toBe("b1");
    expect(options("f-cell")).toEqual([
      ["", text("place.none")],
      ["c1", text("place.cell", { tier: 2, cell: 1 })],
      ["c2", text("place.cell", { tier: 2, cell: 2 })],
      ["c3", text("place.cell", { tier: 1, cell: 1 })],
    ]);
    expect(value("f-cell")).toBe("c3");
    expect(el<HTMLSelectElement>("f-cell").disabled).toBe(false);
    expect(value("f-place-note")).toBe("behind");
  });

  it("add: starts at the place used last", async () => {
    await launch({ storage: { ...LIST, "mybooksort.lastPlace": JSON.stringify({ bookcaseUid: "b1", cellUid: "c2" }) }, seed: placed });
    await click(el("btn-add"));
    expect(value("f-floor")).toBe("f1");
    expect(value("f-case")).toBe("b1");
    expect(value("f-cell")).toBe("c2");
    expect(value("f-place-note")).toBe("");
  });

  it("saving a new book with a cell remembers that place", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.saveLayout(LAYOUT)) });
    await click(el("btn-add"));
    type("f-title", "New");
    const floor = el<HTMLSelectElement>("f-floor");
    floor.value = "f1";
    floor.dispatchEvent(new Event("change", { bubbles: true }));
    const bc = el<HTMLSelectElement>("f-case");
    bc.value = "b1";
    bc.dispatchEvent(new Event("change", { bubbles: true }));
    el<HTMLSelectElement>("f-cell").value = "c1";
    await submit();
    expect(JSON.parse(localStorage.getItem("mybooksort.lastPlace")!)).toEqual({ bookcaseUid: "b1", cellUid: "c1" });
    const place = el("list").querySelector<HTMLElement>(".places .place")!;
    expect(place.dataset.act).toBe("where");
    expect(place.textContent).toBe(` Ground · A · ${text("place.cell", { tier: 2, cell: 1 })}`);
  });
});
