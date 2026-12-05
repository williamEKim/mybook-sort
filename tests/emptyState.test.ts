import { describe, expect, it } from "vitest";
import { emptyKind } from "../src/emptyState";

describe("empty state", () => {
  it("is none while something is shown", () => {
    expect(emptyKind({ view: "library", total: 3, shown: 1, hasLayout: false })).toBeNull();
    expect(emptyKind({ view: "trash", total: 1, shown: 1, hasLayout: false })).toBeNull();
    expect(emptyKind({ view: "places", total: 3, shown: 3, hasLayout: true })).toBeNull();
  });

  it("tells an empty library from an empty Trash", () => {
    expect(emptyKind({ view: "library", total: 0, shown: 0, hasLayout: false })).toBe("library");
    expect(emptyKind({ view: "places", total: 0, shown: 0, hasLayout: true })).toBe("library");
    expect(emptyKind({ view: "trash", total: 0, shown: 0, hasLayout: true })).toBe("trash");
  });

  it("says no results when search or filters hide everything, also in the Trash", () => {
    expect(emptyKind({ view: "library", total: 5, shown: 0, hasLayout: false })).toBe("noResults");
    expect(emptyKind({ view: "trash", total: 2, shown: 0, hasLayout: false })).toBe("noResults");
    expect(emptyKind({ view: "places", total: 5, shown: 0, hasLayout: true })).toBe("noResults");
  });

  it("puts the Places tab without bookcases first", () => {
    expect(emptyKind({ view: "places", total: 0, shown: 0, hasLayout: false })).toBe("places");
    expect(emptyKind({ view: "places", total: 4, shown: 0, hasLayout: false })).toBe("places");
    expect(emptyKind({ view: "places", total: 4, shown: 4, hasLayout: false })).toBe("places");
  });
});
