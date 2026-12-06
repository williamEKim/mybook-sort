// @vitest-environment happy-dom
// Characterization of the Places tab render in src/main.ts (renderPlacesView, renderCaseTiers, renderPlanBlock,
// pvDetails). Not covered: clampCell (it measures layout, which happy-dom does not do) and plan drawing geometry.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Api } from "../src/api";
import type { Layout } from "../src/types";
import { book, click, el, launch, teardown, text, typeSearch, warmUp } from "./helpers/app";

beforeAll(warmUp);
afterEach(teardown);

const tier = (id: string, cells: string[]) => ({ id, cells: cells.map((c) => ({ id: c })) });
const item = (id: string, label: string, x: number) => ({ id, label, x, y: 0, w: 2, h: 1, rot: 0 as const, templateId: "t1" });

/** Ground: bookcases A (b1) and B (b2); Upper: bookcase C (b3). Template t1: top tier cells c1 c2, bottom tier c3 (bottom-up). */
const LAYOUT: Layout = {
  templates: [{ id: "t1", name: "Shelf", numbering: "bottom-up", tiers: [tier("r1", ["c1", "c2"]), tier("r2", ["c3"])] }],
  floors: [
    { id: "f1", name: "Ground", cols: 12, rows: 14, items: [item("b1", "A", 0), item("b2", "B", 4)] },
    { id: "f2", name: "Upper", cols: 12, rows: 14, items: [item("b3", "C", 0)] },
  ],
};

async function place(api: Api, title: string, at: [string, string] | null, extra: Parameters<typeof book>[2] = {}) {
  const b = await api.addBook(book(title, `${title} author`, extra));
  if (!at) return;
  const copy = (await api.listCopies()).find((c) => c.bookUid === b.uid)!;
  await api.updateCopy(copy.uid, { bookcaseUid: at[0], cellUid: at[1], note: "" });
}

/** Ids 1-3 in A top-left, 4 in A bottom, 5 in C, 6-7 not placed. Book 2 is pinned. */
async function library(api: Api) {
  await api.saveLayout(LAYOUT);
  await place(api, "Alpha", ["b1", "c1"]);
  await place(api, "Beta", ["b1", "c1"], { tags: ["status:pinned"] });
  await place(api, "Gamma", ["b1", "c1"]);
  await place(api, "Delta", ["b1", "c3"]);
  await place(api, "Epsilon", ["b3", "c1"]);
  await place(api, "Zeta", null);
  await place(api, "Eta", null, { format: "ebook" });
}

const pv = (key: string) => el("list").querySelector<HTMLDetailsElement>(`details[data-pv="${key}"]`);
const summary = (d: HTMLDetailsElement) => d.querySelector(":scope > summary")!.textContent;
const tab = (view: string) => document.querySelector<HTMLElement>(`.tab[data-view="${view}"]`)!;

async function openPlaces(seed: (api: Api) => Promise<void> = library) {
  await launch({ seed });
  await click(tab("places"));
}

describe("places view", () => {
  it("bar and plan: layout and edit-all buttons, no arrange button, a plan with one tab per floor", async () => {
    await openPlaces();
    const root = el("list").firstElementChild!;
    expect(root.className).toBe("pv");
    const bar = root.querySelector(".pv-bar")!;
    expect([...bar.children].map((b) => [b.getAttribute("data-act"), b.className, b.textContent])).toEqual([
      ["pv-layout", "small", text("layout.edit")],
      ["pv-editall", "small", text("pv.editAll")],
    ]);
    const plan = pv("plan")!;
    expect(plan.className).toBe("pv-floor pv-plan");
    expect(plan.open).toBe(true);
    expect(summary(plan)).toBe(text("pv.plan"));
    expect([...plan.querySelectorAll<HTMLElement>(".po-tabs button")].map((b) => [b.dataset.act, b.dataset.floor, b.getAttribute("aria-pressed"), b.textContent])).toEqual([
      ["pv-planfloor", "f1", "true", "Ground"],
      ["pv-planfloor", "f2", "false", "Upper"],
    ]);
    const cases = [...plan.querySelectorAll("svg [data-case]")];
    expect(cases.length).toBeGreaterThan(0);
    for (const g of cases) expect(g.getAttribute("data-act")).toBe("pv-case");
  });

  it("floors and bookcases in layout order, with book counts; an empty bookcase says so", async () => {
    await openPlaces();
    const floors = [...el("list").querySelectorAll<HTMLDetailsElement>(".pv > details.pv-floor:not(.pv-plan)")];
    expect(floors.map((d) => [d.dataset.pv, summary(d), d.open])).toEqual([
      ["floor:f1", "Ground 4", true],
      ["floor:f2", "Upper 1", true],
      ["unplaced", `${text("places.unplaced")} 2`, true],
    ]);
    expect([...pv("floor:f1")!.querySelectorAll<HTMLDetailsElement>(":scope > details.pv-case")].map((d) => [d.dataset.pv, summary(d), d.open])).toEqual([
      ["case:b1", "A 4", true],
      ["case:b2", "B 0", true],
    ]);
    expect(pv("case:b2")!.querySelector(":scope > p.hint")!.textContent).toBe(text("places.empty"));
    expect(pv("case:b1")!.querySelector(":scope > p.hint")).toBeNull();
  });

  it("tiers and cells: numbered labels, book buttons, an 'N more' button per non-empty cell", async () => {
    await openPlaces();
    const tiers = [...pv("case:b1")!.querySelectorAll<HTMLElement>(":scope > .pv-tier")];
    expect(tiers.map((r) => r.querySelector("strong")!.textContent)).toEqual([text("places.tier", { tier: 2 }), text("places.tier", { tier: 1 })]);
    const cell = tiers[0].querySelector<HTMLElement>('.pv-cell[data-cell="c1"]')!;
    expect(cell.dataset.case).toBe("b1");
    expect(cell.dataset.drop).toBe("cell");
    expect(cell.dataset.total).toBe("3");
    const head = cell.querySelector<HTMLElement>(".pv-no")!;
    expect([head.dataset.act, head.dataset.case, head.dataset.cell, head.textContent]).toEqual(["pv-cell", "b1", "c1", text("places.cell", { cell: 1 })]);
    const books = [...cell.querySelectorAll<HTMLElement>(".pv-book")];
    // copies oldest first (unlike the list, which is newest first)
    expect(books.map((b) => [b.dataset.act, b.dataset.id, b.className, b.title, b.textContent])).toEqual([
      ["where", "1", "pv-book", "Alpha author", "Alpha"],
      ["where", "2", "pv-book pinned", "Beta author", "Beta"],
      ["where", "3", "pv-book", "Gamma author", "Gamma"],
    ]);
    const moreBtn = cell.querySelector<HTMLElement>(".pv-more")!;
    expect(moreBtn.dataset.act).toBe("pv-cell");
    expect(moreBtn.className).toBe("pv-more small pv-clip");
    // current behavior: with 8 or fewer books the hidden "N more" button still carries a negative count (3 - 8)
    expect(moreBtn.textContent).toBe(text("places.more", { n: -5 }));
    const empty = tiers[0].querySelector<HTMLElement>('.pv-cell[data-cell="c2"]')!;
    expect(empty.dataset.total).toBe("0");
    expect(empty.querySelector(".pv-more")).toBeNull();
  });

  it("unplaced books sit in one row with an 'Open list' button", async () => {
    await openPlaces();
    const row = pv("unplaced")!.querySelector<HTMLElement>(":scope > .pv-cell")!;
    expect(row.dataset.drop).toBe("none");
    expect([...row.querySelectorAll<HTMLElement>(".pv-book")].map((b) => b.textContent)).toEqual(["Eta", "Zeta"]);
    const btn = row.lastElementChild as HTMLElement;
    expect([btn.dataset.act, btn.className, btn.textContent]).toEqual(["pv-unplaced", "pv-more small", text("pvList.open")]);
  });

  it("the format filter of the other tabs does not apply here", async () => {
    await launch({ seed: library });
    await click(document.querySelector<HTMLElement>('#format-filter .seg[data-format="ebook"]')!);
    expect(document.querySelectorAll("#list article.card").length).toBe(1);
    await click(tab("places"));
    expect(summary(pv("floor:f1")!)).toBe("Ground 4");
    expect(el("status").textContent).toBe("");
  });

  it("a tap on a book opens its book view", async () => {
    await openPlaces();
    await click(el("list").querySelector<HTMLElement>('.pv-book[data-id="4"]')!);
    const dlg = el<HTMLDialogElement>("book-dialog");
    expect(dlg.open).toBe(true);
    expect(dlg.classList.contains("viewing")).toBe(true);
    expect(el("bv-title-text").textContent).toBe("Delta");
  });
});

describe("opening rules", () => {
  it("a bookcase with more than 20 books starts closed; a cell shows 8 and says how many more", async () => {
    await openPlaces(async (api) => {
      await api.saveLayout(LAYOUT);
      for (let i = 1; i <= 21; i++) await place(api, `Book ${i}`, ["b2", "c3"]);
      for (let i = 1; i <= 20; i++) await place(api, `Other ${i}`, ["b1", "c1"]);
    });
    expect(pv("case:b2")!.open).toBe(false);
    expect(pv("case:b1")!.open).toBe(true);
    const cell = pv("case:b2")!.querySelector<HTMLElement>('.pv-cell[data-cell="c3"]')!;
    expect(cell.dataset.total).toBe("21");
    expect(cell.querySelectorAll(".pv-book").length).toBe(8);
    const moreBtn = cell.querySelector<HTMLElement>(".pv-more")!;
    expect(moreBtn.className).toBe("pv-more small");
    expect(moreBtn.textContent).toBe(text("places.more", { n: 13 }));
  });

  it("while searching: only floors and bookcases with a hit, opened", async () => {
    await openPlaces(async (api) => {
      await api.saveLayout(LAYOUT);
      for (let i = 1; i <= 21; i++) await place(api, `Book ${i}`, ["b2", "c3"]);
      await place(api, "Needle", ["b2", "c1"]);
      await place(api, "Hay", ["b3", "c1"]);
      await place(api, "Loose", null);
    });
    await typeSearch("needle");
    expect([...el("list").querySelectorAll<HTMLDetailsElement>("details.pv-floor:not(.pv-plan), details.pv-case")].map((d) => [d.dataset.pv, summary(d), d.open])).toEqual([
      ["floor:f1", "Ground 1", true],
      ["case:b2", "B 1", true],
    ]);
    expect(pv("unplaced")).toBeNull();
  });

  it("a floor closed by hand stays closed when the view is drawn again", async () => {
    await openPlaces();
    const floor = pv("floor:f2")!;
    floor.open = false;
    floor.dispatchEvent(new Event("toggle"));
    await typeSearch("");
    expect(pv("floor:f2")!.open).toBe(false);
    expect(pv("floor:f1")!.open).toBe(true);
  });
});
