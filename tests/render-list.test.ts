// @vitest-environment happy-dom
// Characterization of the Library/Trash render branches in src/main.ts (render, renderPinSection, tileGrid, empty states).
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Api } from "../src/api";
import { book, click, el, launch, teardown, text, typeSearch, warmUp } from "./helpers/app";

beforeAll(warmUp);
afterEach(teardown);

const LIST = { "mybooksort.viewMode": "list" };
const PIN = "status:pinned";

/** Adds `n` books titled "Book 1" … "Book n" (ids 1 … n). */
async function addMany(api: Api, n: number, extra: Parameters<typeof book>[2] = {}) {
  for (let i = 1; i <= n; i++) await api.addBook(book(`Book ${i}`, "Writer", extra));
}

const ids = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].map((x) => x.dataset.id);
const tab = (view: string) => document.querySelector<HTMLElement>(`.tab[data-view="${view}"]`)!;
const formatSeg = (format: string) => document.querySelector<HTMLElement>(`#format-filter .seg[data-format="${format}"]`)!;

describe("library list and grid", () => {
  it("list mode: one row per book, newest first, counts and chrome", async () => {
    await launch({ storage: LIST, seed: (api) => addMany(api, 3) });
    const list = el("list");
    expect(list.classList.contains("grid-view")).toBe(false);
    expect(ids("#list > article.card.row")).toEqual(["3", "2", "1"]);
    expect(el("page-title").textContent).toBe(text("tab.library"));
    expect(el("page-count").textContent).toBe("3");
    expect(el("count-library").textContent).toBe("3");
    expect(el("count-trash").textContent).toBe("");
    expect(el("status").textContent).toBe("");
    expect(el("btn-more").hidden).toBe(true);
    expect(el("empty").hidden).toBe(true);
    expect(el("trash-bar").hidden).toBe(true);
    expect(el("btn-select").hidden).toBe(false);
    expect(document.querySelector('#view-toggle [data-view-mode="list"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('#view-toggle [data-view-mode="grid"]')!.getAttribute("aria-pressed")).toBe("false");
    expect(tab("library").getAttribute("aria-current")).toBe("page");
    expect(tab("trash").hasAttribute("aria-current")).toBe(false);
  });

  it("grid is the default mode: one tile grid holding every card", async () => {
    await launch({ seed: (api) => addMany(api, 3) });
    const list = el("list");
    expect(list.classList.contains("grid-view")).toBe(true);
    expect(list.children.length).toBe(1);
    expect(list.firstElementChild!.className).toBe("tile-grid");
    expect(ids("#list > .tile-grid > article.card.tile")).toEqual(["3", "2", "1"]);
    expect(document.querySelector('#view-toggle [data-view-mode="grid"]')!.getAttribute("aria-pressed")).toBe("true");
  });

  it("switching the view toggle redraws the same books as rows", async () => {
    await launch({ seed: (api) => addMany(api, 2) });
    await click(document.querySelector('#view-toggle [data-view-mode="list"]')!);
    expect(el("list").classList.contains("grid-view")).toBe(false);
    expect(ids("#list > article.card.row")).toEqual(["2", "1"]);
    expect(localStorage.getItem("mybooksort.viewMode")).toBe("list");
  });
});

describe("pinned section", () => {
  const seed = async (api: Api) => {
    await api.addBook(book("Plain A"));
    await api.addBook(book("Pinned B", "", { tags: [PIN] }));
    await api.addBook(book("Plain C"));
    await api.addBook(book("Pinned D", "", { tags: [PIN, "x"] }));
  };

  it("list: pinned books sit in an open folding section first and are left out of the rows below", async () => {
    await launch({ storage: LIST, seed });
    const first = el("list").firstElementChild as HTMLDetailsElement;
    expect(first.tagName).toBe("DETAILS");
    expect(first.className).toBe("pin-section");
    expect(first.open).toBe(true);
    expect(first.querySelector("summary")!.textContent).toBe(` ${text("pin.section")} 2`);
    expect(ids("#list > .pin-section > article.card.row")).toEqual(["4", "2"]);
    expect(ids("#list > article.card.row")).toEqual(["3", "1"]);
  });

  it("grid: the pinned section holds its own tile grid", async () => {
    await launch({ seed });
    const first = el("list").firstElementChild as HTMLDetailsElement;
    expect(first.className).toBe("grid-pins");
    expect(ids("#list > .grid-pins > .tile-grid > article.card.tile")).toEqual(["4", "2"]);
    expect(ids("#list > .tile-grid > article.card.tile")).toEqual(["3", "1"]);
  });

  it("starts closed when it was closed before, and remembers toggling", async () => {
    await launch({ storage: { ...LIST, "mybooksort.pinsOpen": "0" }, seed });
    const box = el("list").firstElementChild as HTMLDetailsElement;
    expect(box.open).toBe(false);
    box.open = true;
    box.dispatchEvent(new Event("toggle"));
    expect(localStorage.getItem("mybooksort.pinsOpen")).toBe("1");
  });

  it("is not shown in the Trash, where pinned books are ordinary rows", async () => {
    await launch({
      storage: LIST,
      seed: async (api) => {
        await seed(api);
        await api.trashBook(2);
        await api.trashBook(3);
      },
    });
    await click(tab("trash"));
    expect(document.querySelector("#list details")).toBeNull();
    expect(ids("#list > article.card.row")).toEqual(["3", "2"]);
  });
});

describe("paging", () => {
  it("shows 150 rows, then the rest with Show more", async () => {
    await launch({ storage: LIST, seed: (api) => addMany(api, 155) });
    expect(document.querySelectorAll("#list > article.card").length).toBe(150);
    expect(el("btn-more").hidden).toBe(false);
    expect(el("btn-more").textContent).toBe(text("action.showMore"));
    await click(el("btn-more"));
    expect(document.querySelectorAll("#list > article.card").length).toBe(155);
    expect(el("btn-more").hidden).toBe(true);
  });

  it("exactly 150 books: no Show more", async () => {
    await launch({ storage: LIST, seed: (api) => addMany(api, 150) });
    expect(document.querySelectorAll("#list > article.card").length).toBe(150);
    expect(el("btn-more").hidden).toBe(true);
  });

  it("grid pages the same way", async () => {
    await launch({ seed: (api) => addMany(api, 151) });
    expect(document.querySelectorAll("#list > .tile-grid > article.card").length).toBe(150);
    expect(el("btn-more").hidden).toBe(false);
  });

  it("pinned books are shown in full and do not count toward the page", async () => {
    await launch({
      storage: LIST,
      seed: async (api) => {
        await addMany(api, 150);
        await addMany(api, 3, { tags: [PIN] });
      },
    });
    // current behavior: 153 books, all visible at once: the 3 pinned ones are outside the 150-row page
    expect(document.querySelectorAll("#list > .pin-section > article.card").length).toBe(3);
    expect(document.querySelectorAll("#list > article.card").length).toBe(150);
    expect(el("btn-more").hidden).toBe(true);
  });

  it("a new search starts again from the first page", async () => {
    await launch({ storage: LIST, seed: (api) => addMany(api, 151) });
    await click(el("btn-more"));
    expect(document.querySelectorAll("#list > article.card").length).toBe(151);
    expect(el("btn-more").hidden).toBe(true);
    await typeSearch("Book");
    expect(document.querySelectorAll("#list > article.card").length).toBe(150);
    expect(el("btn-more").hidden).toBe(false);
  });
});

describe("search status and empty states", () => {
  it("a search shows 'shown of total' in the status line", async () => {
    await launch({ storage: LIST, seed: async (api) => { await api.addBook(book("Apple")); await api.addBook(book("Banana")); } });
    await typeSearch("apple");
    expect(el("status").textContent).toBe(text("search.results", { shown: 1, total: 2 }));
    expect(el("page-count").textContent).toBe("2");
  });

  it("empty library: title, hint, add and sample buttons, sample note", async () => {
    await launch();
    expect(el("list").children.length).toBe(0);
    expect(el("empty").hidden).toBe(false);
    expect(el("empty-title").textContent).toBe(text("empty.library.title"));
    expect(el("empty-hint").textContent).toBe(text("empty.library.hint"));
    expect(el("empty-icon").querySelector("svg")).not.toBeNull();
    expect(el("empty-actions").hidden).toBe(false);
    expect(el("empty-add").hidden).toBe(false);
    expect(el("empty-sample").hidden).toBe(false);
    expect(el("empty-note").hidden).toBe(false);
    expect(el("empty-clear").hidden).toBe(true);
    expect(el("btn-select").hidden).toBe(true);
    expect(el("page-count").textContent).toBe("0");
  });

  it("the sample button fills the library and says how many were added", async () => {
    await launch({ storage: LIST });
    await click(el("empty-sample"));
    const n = Number(el("count-library").textContent);
    expect(n).toBeGreaterThan(0);
    expect(document.querySelectorAll("#list article.card").length).toBe(Math.min(n, 150));
    expect(el("empty").hidden).toBe(true);
    expect(el("toast").hidden).toBe(false);
    expect(el("toast").textContent).toBe(text("toast.sampleAdded", { n }));
  });

  it("empty Trash: its own title and hint, no actions", async () => {
    await launch({ seed: (api) => addMany(api, 1) });
    await click(tab("trash"));
    expect(el("page-title").textContent).toBe(text("tab.trash"));
    expect(el("page-count").textContent).toBe("0");
    expect(el("empty").hidden).toBe(false);
    expect(el("empty-title").textContent).toBe(text("empty.trash"));
    expect(el("empty-hint").textContent).toBe(text("empty.trash.hint"));
    expect(el("empty-actions").hidden).toBe(true);
    expect(el("trash-bar").hidden).toBe(true);
    expect(el("btn-select").hidden).toBe(true);
  });

  it("Trash with books: trash bar, count on the tab", async () => {
    await launch({ storage: LIST, seed: async (api) => { await addMany(api, 3); await api.trashBook(1); await api.trashBook(3); } });
    expect(el("count-trash").textContent).toBe("2");
    expect(el("count-library").textContent).toBe("1");
    await click(tab("trash"));
    expect(el("trash-bar").hidden).toBe(false);
    expect(ids("#list > article.card.row")).toEqual(["3", "1"]);
    expect(el("page-count").textContent).toBe("2");
    expect(tab("trash").getAttribute("aria-current")).toBe("page");
  });

  it("no search results: the clear button is offered and clears the search", async () => {
    await launch({ storage: LIST, seed: (api) => addMany(api, 2) });
    await typeSearch("zzz");
    expect(el("list").children.length).toBe(0);
    expect(el("empty").hidden).toBe(false);
    expect(el("empty-title").textContent).toBe(text("empty.noResults"));
    expect(el("empty-hint").textContent).toBe(text("empty.noResults.hint"));
    expect(el("empty-actions").hidden).toBe(false);
    expect(el("empty-clear").hidden).toBe(false);
    expect(el("empty-add").hidden).toBe(true);
    expect(el("empty-sample").hidden).toBe(true);
    expect(el("empty-note").hidden).toBe(true);
    expect(el("status").textContent).toBe(text("search.results", { shown: 0, total: 2 }));
    await click(el("empty-clear"));
    expect(el<HTMLInputElement>("search").value).toBe("");
    expect(el("empty").hidden).toBe(true);
    expect(ids("#list > article.card.row")).toEqual(["2", "1"]);
  });

  it("no results from the format filter alone: no clear button", async () => {
    await launch({ storage: LIST, seed: (api) => addMany(api, 2, { format: "physical" }) });
    await click(formatSeg("ebook"));
    expect(formatSeg("ebook").classList.contains("active")).toBe(true);
    expect(formatSeg("").classList.contains("active")).toBe(false);
    expect(el("empty-title").textContent).toBe(text("empty.noResults"));
    // current behavior: the hint says to remove a filter, but the empty state offers no button for it (only a search is clearable)
    expect(el("empty-clear").hidden).toBe(true);
    expect(el("empty-actions").hidden).toBe(true);
    expect(el("status").textContent).toBe(text("search.results", { shown: 0, total: 2 }));
  });

  it("Places tab without a layout: its own empty block in the list, the shared one stays hidden", async () => {
    await launch({ seed: (api) => addMany(api, 2) });
    await click(tab("places"));
    expect(el("page-title").textContent).toBe(text("tab.places"));
    expect(el("list").classList.contains("places-view")).toBe(true);
    expect(el("list").classList.contains("grid-view")).toBe(false);
    expect(el("empty").hidden).toBe(true);
    expect(el("list").querySelector(".empty h2")!.textContent).toBe(text("empty.places.title"));
    expect(el("list").querySelector('.empty [data-act="pv-layout"]')!.textContent).toBe(text("layout.open"));
    expect(el("format-filter").hidden).toBe(true);
    expect(el("view-toggle").hidden).toBe(true);
    expect(el("btn-more").hidden).toBe(true);
    expect(el("btn-select").hidden).toBe(true);
  });
});
