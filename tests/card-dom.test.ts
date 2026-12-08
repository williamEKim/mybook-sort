// @vitest-environment happy-dom
// Characterization of the card DOM in src/bookCards.ts (renderCard, rowMenuEnd, renderTile, renderCover, snippetLine,
// installCoverSprite): ids, aria attributes, data-act names and element order that the 0.8.2-A rule keeps.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { book, el, launch, teardown, text, typeSearch, warmUp } from "./helpers/app";

beforeAll(warmUp);
afterEach(teardown);

const LIST = { "mybooksort.viewMode": "list" };
const card = (id: number) => document.querySelector<HTMLElement>(`#list article.card[data-id="${id}"]`)!;
const childClasses = (node: Element) => [...node.children].map((c) => `${c.tagName.toLowerCase()}.${c.getAttribute("class") ?? ""}`);

describe("list row", () => {
  it("structure: format mark, main block, ⋮ end", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("Dune", "Herbert", { format: "physical" }))) });
    const row = card(1);
    expect(row.tagName).toBe("ARTICLE");
    expect(row.className).toBe("card row viewable");
    expect(childClasses(row)).toEqual(["span.row-fmt", "div.card-main", "div.row-end"]);
    const title = el("row-title-1");
    expect(title.tagName).toBe("H3");
    expect(title.className).toBe("row-title");
    expect(title.textContent).toBe("Dune");
    expect(row.querySelector(".card-main > .row-line > .author")!.textContent).toBe("Herbert");
    const fmt = row.querySelector(".row-fmt")!;
    expect(fmt.querySelector("svg")).not.toBeNull();
    expect(fmt.querySelector(".sr-only")!.textContent).toBe(text("format.physical"));
  });

  it("⋮ button and menu: ids and aria wiring", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("Dune", "Herbert"))) });
    const btn = el("row-more-1");
    expect(btn.tagName).toBe("BUTTON");
    expect(btn.getAttribute("type")).toBe("button");
    expect(btn.className).toBe("row-more ghost");
    expect(btn.getAttribute("title")).toBe(text("action.more"));
    expect(btn.getAttribute("aria-haspopup")).toBe("menu");
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(btn.getAttribute("aria-controls")).toBe("row-menu-1");
    expect(btn.getAttribute("aria-labelledby")).toBe("row-more-label-1 row-title-1");
    expect(el("row-more-label-1").className).toBe("sr-only");
    expect(el("row-more-label-1").textContent).toBe(text("action.more"));
    const menu = el("row-menu-1");
    expect(menu.getAttribute("role")).toBe("menu");
    expect(menu.getAttribute("aria-labelledby")).toBe("row-more-1");
    expect(menu.hidden).toBe(true);
    const items = [...menu.children] as HTMLElement[];
    expect(items.map((x) => [x.dataset.act, x.className, x.textContent])).toEqual([
      ["pin", "row-menu-item", text("action.pin")],
      ["edit", "row-menu-item", text("action.edit")],
      ["trash", "row-menu-item danger", text("action.delete")],
    ]);
    for (const x of items) {
      expect(x.getAttribute("role")).toBe("menuitem");
      expect(x.getAttribute("tabindex")).toBe("-1");
      expect(x.dataset.id).toBe("1");
    }
  });

  it("unknown author and no format", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("Anon"))) });
    const author = card(1).querySelector(".author")!;
    expect(author.className).toBe("author unknown");
    expect(author.textContent).toBe(text("author.unknown"));
    expect(card(1).querySelector(".row-fmt")!.children.length).toBe(0);
  });

  it("tags: two chips and +N; hidden tags are not shown or counted", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("T", "", { tags: ["a", "b", "c", "status:pinned", "loc:1/A/1-1"] }))) });
    const chips = [...document.querySelectorAll("#list .pin-section article .chips > span")].map((x) => [x.className, x.textContent]);
    expect(chips).toEqual([
      ["chip", "#a"],
      ["chip", "#b"],
      ["chip chip-more", "+1"],
    ]);
  });

  it("search marks the matched part of the title", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("Foundation", "Asimov"))) });
    await typeSearch("found");
    const marks = [...el("row-title-1").querySelectorAll("mark")].map((m) => m.textContent);
    expect(marks).toEqual(["Found"]);
    expect(el("row-title-1").textContent).toBe("Foundation");
  });

  it("a match only in the description adds a snippet line", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("Plain", "", { description: "A story about a lighthouse keeper." }))) });
    expect(card(1).querySelector(".row-snippet")).toBeNull();
    await typeSearch("lighthouse");
    const line = card(1).querySelector(".row-snippet")!;
    expect(line.tagName).toBe("P");
    expect(line.querySelector(".row-snippet-label")!.textContent).toBe(text("form.description"));
    expect(line.querySelector("mark")!.textContent).toBe("lighthouse");
  });

  it("Trash rows: restore and purge items, the danger one last", async () => {
    await launch({ storage: LIST, seed: async (api) => { await api.addBook(book("Gone")); await api.trashBook(1); } });
    document.querySelector<HTMLElement>('.tab[data-view="trash"]')!.click();
    const items = [...el("row-menu-1").children] as HTMLElement[];
    expect(items.map((x) => [x.dataset.act, x.className])).toEqual([
      ["restore", "row-menu-item"],
      ["purge", "row-menu-item danger"],
    ]);
  });
});

describe("grid card", () => {
  it("structure: cover button, name block with format, title, author and ⋮", async () => {
    await launch({ seed: async (api) => void (await api.addBook(book("Dune", "Herbert", { format: "ebook" }))) });
    const tile = card(1);
    expect(tile.className).toBe("card tile viewable");
    expect(childClasses(tile)).toEqual(["button.tile-cover", "div.tile-name"]);
    const cover = tile.querySelector<HTMLElement>("button.tile-cover")!;
    expect(cover.getAttribute("type")).toBe("button");
    expect(cover.getAttribute("aria-labelledby")).toBe("tile-view-1 row-title-1");
    expect(el("tile-view-1").className).toBe("sr-only");
    expect(el("tile-view-1").textContent).toBe(text("dialog.view"));
    const art = cover.querySelector<HTMLElement>(".cover")!;
    expect(art.className).toMatch(/^cover tone-[a-z]+$/);
    expect(art.getAttribute("aria-hidden")).toBe("true");
    expect(childClasses(art)).toEqual(["svg.cover-icon", "span.cover-title", "span.cover-author"]);
    expect(art.querySelector(".cover-title")!.textContent).toBe("Dune");
    expect(art.querySelector(".cover-author")!.textContent).toBe("Herbert");
    const name = tile.querySelector(".tile-name")!;
    expect(childClasses(name)).toEqual(["span.row-fmt", "div.tile-text", "div.row-end"]);
    expect(el("row-title-1").className).toBe("tile-title");
    expect(el("row-more-1").getAttribute("aria-labelledby")).toBe("row-more-label-1 row-title-1");
    expect(tile.querySelector(".chips")).toBeNull();
  });

  it("cover icon is a <use> of a symbol in the sprite put into the page once", async () => {
    await launch({ seed: async (api) => { await api.addBook(book("A", "x", { tags: ["poetry"] })); await api.addBook(book("B", "y")); } });
    const sprites = document.querySelectorAll("body > .cover-sprite");
    expect(sprites.length).toBe(1);
    expect(document.body.firstElementChild).toBe(sprites[0]);
    expect(sprites[0].getAttribute("aria-hidden")).toBe("true");
    for (const svg of document.querySelectorAll("#list svg.cover-icon")) {
      expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.getAttribute("focusable")).toBe("false");
      const href = svg.querySelector("use")!.getAttribute("href")!;
      expect(href).toMatch(/^#cover-/);
      expect(sprites[0].querySelector(`symbol${href}`)).not.toBeNull();
    }
  });

  it("an e-document gets a page cover without author", async () => {
    await launch({ seed: async (api) => void (await api.addBook(book("Memo", "Kim", { format: "edoc" }))) });
    const art = card(1).querySelector(".cover")!;
    expect(art.className).toBe("cover doc");
    expect([...art.children].map((c) => c.tagName.toLowerCase())).toEqual(["svg", "span"]);
    expect(art.children[1].className).toBe("cover-title");
    expect(art.children[1].textContent).toBe("Memo");
    expect(art.querySelector(".cover-author")).toBeNull();
  });

  it("unknown author on the cover and in the name block", async () => {
    await launch({ seed: async (api) => void (await api.addBook(book("Anon"))) });
    expect(card(1).querySelector(".cover-author")!.textContent).toBe(text("author.unknown"));
    expect(card(1).querySelector(".tile-text .author.unknown")!.textContent).toBe(text("author.unknown"));
  });

  it("a tag match shows a snippet line with the matched tag, since cards show no tags", async () => {
    await launch({ seed: async (api) => void (await api.addBook(book("Plain", "", { tags: ["kitchen"] }))) });
    await typeSearch("kitchen");
    const line = card(1).querySelector(".row-snippet")!;
    expect(line.querySelector(".row-snippet-label")!.textContent).toBe(text("form.tags"));
    expect(line.querySelector(".chip")!.textContent).toBe("#kitchen");
  });
});
