// @vitest-environment happy-dom
// Characterization of the #list click delegation in src/main.ts (card tap → book view), the ⋮ menus in
// src/bookCards.ts and the menu actions (onCardAction) in src/bookDialog.ts.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Api } from "../src/api";
import { book, click, el, launch, teardown, text, warmUp } from "./helpers/app";

beforeAll(warmUp);
afterEach(teardown);

const LIST = { "mybooksort.viewMode": "list" };

async function two(api: Api) {
  await api.addBook(book("First", "Ann", { tags: ["red"] }));
  await api.addBook(book("Second", "Bo"));
}

const card = (id: number) => document.querySelector<HTMLElement>(`#list article.card[data-id="${id}"]`)!;
const more = (id: number) => el<HTMLButtonElement>(`row-more-${id}`);
const menu = (id: number) => el(`row-menu-${id}`);
const item = (id: number, act: string) => menu(id).querySelector<HTMLElement>(`[data-act="${act}"]`)!;
const tab = (view: string) => document.querySelector<HTMLElement>(`.tab[data-view="${view}"]`)!;
const bookDialog = () => el<HTMLDialogElement>("book-dialog");

describe("⋮ menu", () => {
  it("opens and closes on its button", async () => {
    await launch({ storage: LIST, seed: two });
    expect(menu(1).hidden).toBe(true);
    expect(more(1).getAttribute("aria-expanded")).toBe("false");
    await click(more(1));
    expect(menu(1).hidden).toBe(false);
    expect(more(1).getAttribute("aria-expanded")).toBe("true");
    await click(more(1));
    expect(menu(1).hidden).toBe(true);
    expect(more(1).getAttribute("aria-expanded")).toBe("false");
  });

  it("only one menu is open at a time", async () => {
    await launch({ storage: LIST, seed: two });
    await click(more(1));
    await click(more(2));
    expect(menu(1).hidden).toBe(true);
    expect(more(1).getAttribute("aria-expanded")).toBe("false");
    expect(menu(2).hidden).toBe(false);
  });

  it("a press outside the menu closes it", async () => {
    await launch({ storage: LIST, seed: two });
    await click(more(1));
    el("page-title").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(menu(1).hidden).toBe(true);
  });

  it("Escape closes it", async () => {
    await launch({ storage: LIST, seed: two });
    await click(more(1));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(menu(1).hidden).toBe(true);
    expect(more(1).getAttribute("aria-expanded")).toBe("false");
  });

  it("the grid card has the same ⋮ menu", async () => {
    await launch({ seed: two });
    await click(more(2));
    expect(menu(2).hidden).toBe(false);
    expect([...menu(2).querySelectorAll<HTMLElement>("[data-act]")].map((x) => x.dataset.act)).toEqual(["pin", "edit", "trash"]);
  });
});

describe("menu actions", () => {
  it("Pin moves the book into the pinned section and the item then reads Unpin", async () => {
    await launch({ storage: LIST, seed: two });
    expect(item(1, "pin").textContent).toBe(text("action.pin"));
    await click(more(1));
    await click(item(1, "pin"));
    expect(document.querySelector('#list > .pin-section > article.card[data-id="1"]')).not.toBeNull();
    expect(item(1, "pin").textContent).toBe(text("action.unpin"));
    expect(menu(1).hidden).toBe(true);
    expect(document.activeElement).toBe(more(1));
    await click(more(1));
    await click(item(1, "pin"));
    expect(document.querySelector("#list > .pin-section")).toBeNull();
    expect(item(1, "pin").textContent).toBe(text("action.pin"));
  });

  it("Edit opens the edit form filled with the book", async () => {
    await launch({ storage: LIST, seed: two });
    await click(more(1));
    await click(item(1, "edit"));
    expect(bookDialog().open).toBe(true);
    expect(bookDialog().classList.contains("viewing")).toBe(false);
    expect(el("book-dialog-title").textContent).toBe(text("dialog.edit"));
    expect(el<HTMLInputElement>("f-title").value).toBe("First");
    expect(el<HTMLInputElement>("f-author").value).toBe("Ann");
  });

  it("Edit closes the ⋮ menu itself (the list is not redrawn)", async () => {
    await launch({ storage: LIST, seed: two });
    await click(more(1));
    await click(item(1, "edit"));
    expect(bookDialog().open).toBe(true);
    expect(menu(1).hidden).toBe(true);
    expect(more(1).getAttribute("aria-expanded")).toBe("false");
  });

  it("Delete moves the book to the Trash with an undo toast; Undo brings it back", async () => {
    await launch({ storage: LIST, seed: two });
    await click(more(1));
    await click(item(1, "trash"));
    expect(card(1)).toBeNull();
    expect(el("count-trash").textContent).toBe("1");
    expect(el("toast").hidden).toBe(false);
    expect(el("toast").querySelector("span")!.textContent).toBe(text("toast.trashed", { title: "First" }));
    await click(el("toast").querySelector("button")!);
    expect(el("toast").hidden).toBe(true);
    expect(card(1)).not.toBeNull();
    expect(el("count-trash").textContent).toBe("");
  });

  it("in the Trash the menu offers Restore and Delete forever", async () => {
    await launch({ storage: LIST, seed: async (api) => { await two(api); await api.trashBook(1); await api.trashBook(2); } });
    await click(tab("trash"));
    expect([...menu(1).querySelectorAll<HTMLElement>("[data-act]")].map((x) => [x.dataset.act, x.textContent])).toEqual([
      ["restore", text("action.restore")],
      ["purge", text("action.deleteForever")],
    ]);
    await click(more(1));
    await click(item(1, "restore"));
    expect(el("count-trash").textContent).toBe("1");
    expect(el("toast").textContent).toBe(text("toast.restored", { title: "First" }));
  });

  it("Delete forever asks first and removes the record on OK", async () => {
    await launch({ storage: LIST, seed: async (api) => { await two(api); await api.trashBook(2); } });
    await click(tab("trash"));
    await click(more(2));
    await click(item(2, "purge"));
    expect(el<HTMLDialogElement>("confirm-dialog").open).toBe(true);
    expect(el("confirm-text").textContent).toBe(text("confirm.purge", { title: "Second" }));
    expect(el("confirm-ok").textContent).toBe(text("action.deleteForever"));
    await click(el("confirm-ok"));
    expect(el("count-trash").textContent).toBe("");
    expect(el("count-library").textContent).toBe("1");
    expect(el("toast").textContent).toBe(text("toast.purged", { title: "Second" }));
  });
});

describe("card tap", () => {
  it("a tap on a list row opens the read-only book view", async () => {
    await launch({ storage: LIST, seed: two });
    await click(card(1).querySelector(".row-title")!);
    expect(bookDialog().open).toBe(true);
    expect(bookDialog().classList.contains("viewing")).toBe(true);
    expect(el("book-view").hidden).toBe(false);
    expect(el("book-fields").hidden).toBe(true);
    expect(el("book-save").textContent).toBe(text("action.edit"));
    expect(el("book-cancel").textContent).toBe(text("action.close"));
  });

  it("a tap on a tag chip does not open it", async () => {
    await launch({ storage: LIST, seed: two });
    await click(card(1).querySelector(".chip")!);
    expect(bookDialog().open).toBe(false);
  });

  it("a tap on the grid cover opens the book view", async () => {
    await launch({ seed: two });
    await click(card(2).querySelector("button.tile-cover")!);
    expect(bookDialog().open).toBe(true);
    expect(bookDialog().classList.contains("viewing")).toBe(true);
  });

  it("in the Trash a tap opens nothing", async () => {
    await launch({ storage: LIST, seed: async (api) => { await two(api); await api.trashBook(1); } });
    await click(tab("trash"));
    // current behavior: Trash rows carry the "viewable" class too; only the click handler's view check keeps them from opening
    expect(card(1).classList.contains("viewable")).toBe(true);
    await click(card(1).querySelector(".row-title")!);
    expect(bookDialog().open).toBe(false);
  });

  it("in the Trash grid the cover is not a button and a tap opens nothing", async () => {
    await launch({ seed: async (api) => { await two(api); await api.trashBook(1); } });
    await click(tab("trash"));
    expect(card(1).querySelector(".tile-cover")!.tagName).toBe("DIV");
    await click(card(1).querySelector(".tile-cover")!);
    expect(bookDialog().open).toBe(false);
  });

  it("in selection mode a tap selects instead of opening", async () => {
    await launch({ storage: LIST, seed: two });
    await click(el("btn-select"));
    await click(card(1).querySelector(".row-title")!);
    expect(bookDialog().open).toBe(false);
    expect(card(1).classList.contains("selected")).toBe(true);
  });
});
