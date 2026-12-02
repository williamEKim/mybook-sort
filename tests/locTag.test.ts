import { describe, expect, it } from "vitest";
import { buildPrompt } from "../src/llmPrompt";
import { applyLocTags, isLocTag, layoutForPrompt, locCases, locToken, parseLocTag, resolveLocTag } from "../src/locTag";
import type { Book, BookCopy, Layout } from "../src/types";

const tpl = (id: string, rows: number[], numbering?: "bottom-up") => ({
  id,
  name: id,
  numbering,
  tiers: rows.map((n, i) => ({ id: `${id}-t${i}`, cells: Array.from({ length: n }, (_, j) => ({ id: `${id}-t${i}c${j}` })) })),
});
const layout = {
  templates: [tpl("A", [3, 2]), tpl("B", [2], "bottom-up")],
  floors: [
    { id: "f1", name: "1F", cols: 10, rows: 10, items: [{ id: "k1", label: "Living room", x: 0, y: 0, w: 3, h: 1, rot: 0, templateId: "A" }, { id: "k2", label: "", x: 5, y: 0, w: 2, h: 1, rot: 0, templateId: "B" }] },
    { id: "f2", name: "Second floor", cols: 10, rows: 10, items: [{ id: "k3", label: "Study", x: 0, y: 0, w: 3, h: 1, rot: 0, templateId: "A" }] },
  ],
} as unknown as Layout;

const book = (id: number, tags: string[]): Book => ({ id, uid: `b${id}`, title: `T${id}`, author: "A", publisher: "", tags, description: "", format: "physical", createdAt: 0, updatedAt: 0, deletedAt: null });
const copy = (n: number, cell: string | null = null): BookCopy => ({ uid: `c${n}`, bookUid: `b${n}`, bookcaseUid: cell ? "k1" : null, cellUid: cell, note: "n", createdAt: 0, updatedAt: 0 });

describe("loc tags", () => {
  it("recognises and parses the tag", () => {
    expect(isLocTag("loc:1F/x/1-1")).toBe(true);
    expect(isLocTag("LOC:1F/x/1-1")).toBe(true);
    expect(isLocTag("local")).toBe(false);
    expect(parseLocTag("loc:1F/Living_room/3-12")).toEqual({ floor: "1F", bookcase: "Living_room", tier: 3, cell: 12 });
    expect(parseLocTag("loc:1F/Living_room")).toBeNull();
    expect(parseLocTag("loc:1F/Living_room/a-b")).toBeNull();
  });

  it("writes names without spaces, slashes or commas", () => {
    expect(locToken(" Living room ")).toBe("Living_room");
    expect(locToken("A/B, C")).toBe("A_B_C");
  });

  it("names unnamed bookcases by their number on the floor", () => {
    expect(locCases(layout).map((c) => c.caseName)).toEqual(["Living room", "case2", "Study"]);
  });

  it("resolves a tag to the cell, ignoring case, with the tier numbers people see", () => {
    // tier 2 of template A is the second row top-down (numbering top-down: tiers are numbered from the top)
    expect(resolveLocTag(layout, "loc:1f/living_room/1-3")).toEqual({ bookcaseUid: "k1", cellUid: "A-t0c2" });
    expect(resolveLocTag(layout, "loc:1F/Living_room/2-1")).toEqual({ bookcaseUid: "k1", cellUid: "A-t1c0" });
    expect(resolveLocTag(layout, "loc:Second_floor/Study/1-1")).toEqual({ bookcaseUid: "k3", cellUid: "A-t0c0" });
    expect(resolveLocTag(layout, "loc:1F/case2/1-2")).toEqual({ bookcaseUid: "k2", cellUid: "B-t0c1" });
  });

  it("does not resolve a place the layout does not have", () => {
    expect(resolveLocTag(layout, "loc:1F/Living_room/9-1")).toBeNull();
    expect(resolveLocTag(layout, "loc:1F/Garage/1-1")).toBeNull();
    expect(resolveLocTag(layout, "loc:3F/Living_room/1-1")).toBeNull();
    expect(resolveLocTag({ templates: [], floors: [] }, "loc:1F/Living_room/1-1")).toBeNull();
  });

  it("lists the layout for a prompt", () => {
    const text = layoutForPrompt(layout, { tier: "tier", cell: "cell", cells: "cells" });
    expect(text.split("\n")).toHaveLength(3);
    expect(text).toContain("loc:1F/Living_room/<tier>-<cell>");
    expect(text).toContain("tier 1: 3 cells, tier 2: 2 cells");
    expect(text).toContain("loc:Second_floor/Study/");
  });
});

describe("applyLocTags", () => {
  function run(books: Book[], copies: BookCopy[]) {
    const calls: string[] = [];
    return {
      calls,
      go: () =>
        applyLocTags({
          books,
          copies,
          layout,
          updateCopy: async (uid, input) => void calls.push(`copy ${uid} -> ${input.cellUid} (${input.note})`),
          updateBook: async (id, input) => void calls.push(`book ${id} tags ${JSON.stringify(input.tags)}`),
        }),
    };
  }

  it("places an unplaced book and drops the tag, keeping other tags", async () => {
    const r = run([book(1, ["a", "loc:1F/Living_room/1-2", "b"])], [copy(1)]);
    expect(await r.go()).toEqual({ placed: 1, cleared: 0, left: 0 });
    expect(r.calls).toEqual(['copy c1 -> A-t0c1 (n)', 'book 1 tags ["a","b"]']);
  });

  it("keeps a tag the layout cannot place", async () => {
    const r = run([book(1, ["loc:1F/Garage/1-1"])], [copy(1)]);
    expect(await r.go()).toEqual({ placed: 0, cleared: 0, left: 1 });
    expect(r.calls).toEqual([]);
  });

  it("only drops the tag of a book that already has a place", async () => {
    const r = run([book(1, ["loc:1F/Living_room/1-2"])], [copy(1, "A-t1c0")]);
    expect(await r.go()).toEqual({ placed: 0, cleared: 1, left: 0 });
    expect(r.calls).toEqual(["book 1 tags []"]);
  });

  it("ignores trashed books and books without a tag", async () => {
    const trashed = { ...book(2, ["loc:1F/Living_room/1-1"]), deletedAt: 5 };
    const r = run([book(1, ["x"]), trashed], [copy(1), copy(2)]);
    expect(await r.go()).toEqual({ placed: 0, cleared: 0, left: 0 });
  });
});

describe("buildPrompt", () => {
  const t = (key: string, vars: Record<string, string | number> = {}) => `<${key}${Object.entries(vars).map(([k, v]) => `|${k}=${v}`).join("")}>`;
  it("includes the layout and asks for the place only when given one", () => {
    const withLayout = buildPrompt(t, "- loc:1F/A/<tier>-<cell>");
    expect(withLayout).toContain("<llm.layout|layout=- loc:1F/A/<tier>-<cell>>");
    expect(withLayout).toContain("llm.askPlace");
    const without = buildPrompt(t, null);
    expect(without).not.toContain("llm.layout");
    expect(without).toContain("llm.noPlace");
  });
});
