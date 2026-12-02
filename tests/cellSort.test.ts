import { beforeEach, describe, expect, it } from "vitest";
import { loadSorts, saveSort, sortUids } from "../src/cellSort";

const keys = new Map([
  ["a", { title: "Zebra", author: "Kim" }],
  ["b", { title: "apple 10", author: "" }],
  ["c", { title: "apple 9", author: "Lee" }],
  ["d", { title: "Banana", author: "Lee" }],
]);

describe("sortUids", () => {
  it("keeps the incoming order by default and never mutates", () => {
    const input = ["d", "c", "b", "a"];
    expect(sortUids(input, keys, "added")).toEqual(["d", "c", "b", "a"]);
    sortUids(input, keys, "title");
    expect(input).toEqual(["d", "c", "b", "a"]);
  });

  it("sorts by title ignoring case, with numbers in numeric order", () => {
    expect(sortUids(["a", "b", "c"], keys, "title")).toEqual(["c", "b", "a"]);
  });

  it("sorts by author, books without an author last, ties by title", () => {
    expect(sortUids(["b", "c", "a", "d"], keys, "author")).toEqual(["a", "c", "d", "b"]);
  });
});

describe("remembered sort", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
  });

  it("stores a mode per cell and forgets the default", () => {
    saveSort("c1", "title");
    saveSort("c2", "author");
    expect(loadSorts()).toEqual({ c1: "title", c2: "author" });
    saveSort("c1", "added");
    expect(loadSorts()).toEqual({ c2: "author" });
  });

  it("ignores damaged storage", () => {
    store.set("mybooksort.cellSort", "{oops");
    expect(loadSorts()).toEqual({});
    store.set("mybooksort.cellSort", JSON.stringify({ x: "nonsense", y: "title" }));
    expect(loadSorts()).toEqual({ y: "title" });
  });
});
