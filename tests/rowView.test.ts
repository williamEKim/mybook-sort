import { describe, expect, it } from "vitest";
import { rowTags, snippetField } from "../src/rowView";

const m = [[0, 1]] as [number, number][];

describe("rowTags", () => {
  it("shows up to two tags and counts the rest as +N", () => {
    expect(rowTags(["a", "b"], {})).toEqual({ shown: [0, 1], more: 0, hiddenMatched: [] });
    expect(rowTags(["a", "b", "c", "d"], {})).toEqual({ shown: [0, 1], more: 2, hiddenMatched: [] });
  });
  it("never counts hidden tags", () => {
    expect(rowTags(["loc:1F/A/1-1", "a", "status:pinned", "b", "c"], {})).toEqual({ shown: [1, 3], more: 1, hiddenMatched: [] });
    expect(rowTags(["status:pinned"], {})).toEqual({ shown: [], more: 0, hiddenMatched: [] });
  });
  it("puts matched tags first and reports matches that did not fit", () => {
    expect(rowTags(["a", "b", "c"], { 2: m })).toEqual({ shown: [2, 0], more: 1, hiddenMatched: [] });
    expect(rowTags(["a", "b", "c"], { 0: m, 1: m, 2: m })).toEqual({ shown: [0, 1], more: 1, hiddenMatched: [2] });
  });
});

describe("snippetField", () => {
  const tags = ["x", "y", "z"];
  const hit = (ranges: object, tagRanges: Record<number, [number, number][]> = {}) => ({ ranges, tagRanges });
  const field = (h: ReturnType<typeof hit>) => snippetField(h, rowTags(tags, h.tagRanges));

  it("is empty without a search", () => {
    expect(field(hit({}))).toBeNull();
  });
  it("shows a field the row hides when only it matched", () => {
    expect(field(hit({ description: m }))).toBe("description");
    expect(field(hit({ publisher: m }))).toBe("publisher");
    expect(field(hit({ description: m, publisher: m }))).toBe("description");
    expect(field(hit({}, { 0: m, 1: m, 2: m }))).toBeNull(); // a shown tag matched
  });
  it("shows tags pushed behind +N only when nothing shown matched", () => {
    const h = { ranges: {}, tagRanges: { 2: m } };
    expect(snippetField(h, { shown: [0, 1], more: 1, hiddenMatched: [2] })).toBe("tags");
  });
  it("is empty when the title, the author or a shown tag matched too", () => {
    expect(field(hit({ title: m, description: m }))).toBeNull();
    expect(field(hit({ author: m, publisher: m }))).toBeNull();
    expect(field(hit({ description: m }, { 1: m }))).toBeNull();
  });
});
