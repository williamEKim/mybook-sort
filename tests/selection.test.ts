// @vitest-environment happy-dom
// Characterization of selection mode in src/selectionMode.ts (enterSelection, toggleSelected, toggleSelectAll, updateSelectionBar, bulk actions).
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Api } from "../src/api";
import { book, click, el, launch, settle, teardown, text, typeSearch, warmUp } from "./helpers/app";

beforeAll(warmUp);
afterEach(teardown);

const LIST = { "mybooksort.viewMode": "list" };

/** Books 1-3 are apples, 4-5 are pears (ids in that order). */
async function fruit(api: Api) {
  for (const title of ["Apple one", "Apple two", "Apple three", "Pear one", "Pear two"]) await api.addBook(book(title));
}

const card = (id: number) => document.querySelector<HTMLElement>(`#list article.card[data-id="${id}"]`)!;
const selected = () => [...document.querySelectorAll<HTMLElement>("#list article.card.selected")].map((x) => Number(x.dataset.id));
const selAll = () => el<HTMLInputElement>("sel-all");
const tab = (view: string) => document.querySelector<HTMLElement>(`.tab[data-view="${view}"]`)!;

async function toggleAll() {
  selAll().checked = !selAll().checked;
  selAll().dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
}

describe("entering and leaving", () => {
  it("Select turns rows into checkboxes and shows the bar with nothing selected", async () => {
    await launch({ storage: LIST, seed: fruit });
    await click(el("btn-select"));
    expect(el("app").classList.contains("selecting")).toBe(true);
    expect(el("selbar").hidden).toBe(false);
    expect(el("btn-select").hidden).toBe(true);
    const rows = document.querySelectorAll<HTMLElement>("#list > article.card");
    expect(rows.length).toBe(5);
    for (const row of rows) {
      expect(row.classList.contains("selectable")).toBe(true);
      expect(row.classList.contains("viewable")).toBe(false);
      expect(row.querySelector<HTMLInputElement>("input.sel-box")!.checked).toBe(false);
      expect(row.querySelector(".row-more")).toBeNull();
    }
    expect(card(1).querySelector(".sel-box")!.getAttribute("aria-label")).toBe(text("select.item", { title: "Apple one" }));
    expect(el("sel-count").textContent).toBe(text("select.countNone"));
    expect(selAll().checked).toBe(false);
    expect(selAll().indeterminate).toBe(false);
    expect(selAll().disabled).toBe(false);
    expect(el("sel-export").hidden).toBe(false);
    expect(el("sel-restore").hidden).toBe(true);
    expect(el("sel-delete").textContent).toBe(text("select.delete"));
    for (const id of ["sel-export", "sel-restore", "sel-delete"]) expect(el<HTMLButtonElement>(id).disabled).toBe(true);
  });

  it("grid cards get a checkbox and a cover that is not a button", async () => {
    await launch({ seed: fruit });
    await click(el("btn-select"));
    const tile = card(1);
    expect(tile.className).toBe("card tile selectable");
    expect(tile.querySelector("input.sel-box")).not.toBeNull();
    expect(tile.querySelector(".tile-cover")!.tagName).toBe("DIV");
    expect(tile.querySelector(".row-more")).toBeNull();
  });

  it("Done leaves selection mode and forgets the selection", async () => {
    await launch({ storage: LIST, seed: fruit });
    await click(el("btn-select"));
    await click(card(1));
    await click(el("sel-done"));
    expect(el("app").classList.contains("selecting")).toBe(false);
    expect(el("selbar").hidden).toBe(true);
    expect(el("btn-select").hidden).toBe(false);
    expect(card(1).classList.contains("viewable")).toBe(true);
    await click(el("btn-select"));
    expect(selected()).toEqual([]);
  });

  it("switching tabs leaves selection mode", async () => {
    await launch({ storage: LIST, seed: async (api) => { await fruit(api); await api.trashBook(5); } });
    await click(el("btn-select"));
    await click(card(1));
    await click(tab("trash"));
    expect(el("selbar").hidden).toBe(true);
    expect(el("app").classList.contains("selecting")).toBe(false);
  });
});

describe("picking", () => {
  it("tapping a card toggles it and updates count, select-all state and buttons", async () => {
    await launch({ storage: LIST, seed: fruit });
    await click(el("btn-select"));
    await click(card(2));
    expect(selected()).toEqual([2]);
    expect(card(2).querySelector<HTMLInputElement>(".sel-box")!.checked).toBe(true);
    expect(el("sel-count").textContent).toBe(text("select.count", { n: 1 }));
    expect(selAll().checked).toBe(false);
    expect(selAll().indeterminate).toBe(true);
    for (const id of ["sel-export", "sel-delete"]) expect(el<HTMLButtonElement>(id).disabled).toBe(false);
    await click(card(2));
    expect(selected()).toEqual([]);
    expect(el("sel-count").textContent).toBe(text("select.countNone"));
    expect(selAll().indeterminate).toBe(false);
    expect(el<HTMLButtonElement>("sel-delete").disabled).toBe(true);
  });

  it("select all picks everything the search shows, then clears it", async () => {
    await launch({ storage: LIST, seed: fruit });
    await typeSearch("apple");
    await click(el("btn-select"));
    await toggleAll();
    expect(selected().sort()).toEqual([1, 2, 3]);
    expect(el("sel-count").textContent).toBe(text("select.count", { n: 3 }));
    expect(selAll().checked).toBe(true);
    expect(selAll().indeterminate).toBe(false);
    await toggleAll();
    expect(selected()).toEqual([]);
    expect(selAll().checked).toBe(false);
  });

  it("select all counts records past the first page", async () => {
    await launch({ storage: LIST, seed: async (api) => { for (let i = 1; i <= 152; i++) await api.addBook(book(`Book ${i}`)); } });
    await click(el("btn-select"));
    await toggleAll();
    expect(document.querySelectorAll("#list > article.card").length).toBe(150);
    expect(el("sel-count").textContent).toBe(text("select.count", { n: 152 }));
    expect(selAll().checked).toBe(true);
  });

  it("changing the search drops selected records that are no longer shown, and does not bring them back", async () => {
    await launch({ storage: LIST, seed: fruit });
    await click(el("btn-select"));
    await click(card(1));
    await click(card(4));
    expect(el("sel-count").textContent).toBe(text("select.count", { n: 2 }));
    await typeSearch("apple");
    expect(selected()).toEqual([1]);
    expect(el("sel-count").textContent).toBe(text("select.count", { n: 1 }));
    await typeSearch("");
    expect(selected()).toEqual([1]);
  });

  it("a search with no results disables select all", async () => {
    await launch({ storage: LIST, seed: fruit });
    await click(el("btn-select"));
    await typeSearch("zzz");
    expect(el("selbar").hidden).toBe(false);
    expect(selAll().disabled).toBe(true);
    expect(selAll().checked).toBe(false);
  });
});

describe("bulk actions", () => {
  it("Move to Trash asks first, then trashes only the selected (visible) records", async () => {
    await launch({ storage: LIST, seed: fruit });
    await typeSearch("pear");
    await click(el("btn-select"));
    await toggleAll();
    await click(el("sel-delete"));
    const dlg = el<HTMLDialogElement>("confirm-dialog");
    expect(dlg.open).toBe(true);
    expect(el("confirm-text").textContent).toBe(text("confirm.trashN", { n: 2 }));
    expect(el("confirm-ok").textContent).toBe(text("select.delete"));
    await click(el("confirm-ok"));
    expect(dlg.open).toBe(false);
    expect(el("selbar").hidden).toBe(true);
    expect(el("count-library").textContent).toBe("3");
    expect(el("count-trash").textContent).toBe("2");
    expect(el("toast").querySelector("span")!.textContent).toBe(text("toast.trashedN", { n: 2 }));
    expect(el("toast").querySelector("button")!.textContent).toBe(text("action.undo"));
    await typeSearch("");
    expect(document.querySelectorAll("#list > article.card").length).toBe(3);
  });

  it("cancelling the question changes nothing and stays in selection mode", async () => {
    await launch({ storage: LIST, seed: fruit });
    await click(el("btn-select"));
    await click(card(1));
    await click(el("sel-delete"));
    await click(document.querySelector<HTMLElement>('#confirm-dialog button[value="cancel"]')!);
    expect(el<HTMLDialogElement>("confirm-dialog").open).toBe(false);
    expect(el("count-library").textContent).toBe("5");
    expect(el("selbar").hidden).toBe(false);
    expect(selected()).toEqual([1]);
  });

  it("in the Trash the bar offers Restore and Delete forever instead of Export", async () => {
    await launch({ storage: LIST, seed: async (api) => { await fruit(api); await api.trashBook(1); await api.trashBook(2); } });
    await click(tab("trash"));
    await click(el("btn-select"));
    expect(el("sel-export").hidden).toBe(true);
    expect(el("sel-restore").hidden).toBe(false);
    expect(el("sel-delete").textContent).toBe(text("select.purge"));
    await click(card(1));
    await click(el("sel-restore"));
    expect(el("count-trash").textContent).toBe("1");
    expect(el("count-library").textContent).toBe("4");
    expect(el("toast").textContent).toBe(text("toast.restoredN", { n: 1 }));
    expect(el("selbar").hidden).toBe(true);
  });

  it("Delete forever in the Trash asks with its own text, then removes the records", async () => {
    await launch({ storage: LIST, seed: async (api) => { await fruit(api); await api.trashBook(1); await api.trashBook(2); } });
    await click(tab("trash"));
    await click(el("btn-select"));
    await toggleAll();
    await click(el("sel-delete"));
    expect(el("confirm-text").textContent).toBe(text("confirm.purgeN", { n: 2 }));
    expect(el("confirm-ok").textContent).toBe(text("select.purge"));
    await click(el("confirm-ok"));
    expect(el("count-trash").textContent).toBe("");
    expect(el("count-library").textContent).toBe("3");
    expect(el("toast").textContent).toBe(text("toast.purgedN", { n: 2 }));
    expect(el("empty-title").textContent).toBe(text("empty.trash"));
  });
});
