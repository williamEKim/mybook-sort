import { describe, expect, it } from "vitest";
import { addTier, applyCounts, cellIds, labelsOf, locateCell, makeTemplate, moveTier, parseShorthand, parseTemplate, removeTier, removedCellIds, setCellCount, setName, setNumbering, shorthand, tierNumber } from "../src/bookcase/model";

let n = 0;
const id = () => `i${++n}`;
const tpl = (counts = [2, 1, 1]) => makeTemplate("t", " Case ", counts, id);

describe("makeTemplate", () => {
  it("builds tiers top to bottom with the given cell counts", () => {
    const t = tpl([3, 2, 3]);
    expect(shorthand(t)).toBe("3,2,3");
    expect(t.name).toBe("Case");
    expect(t.numbering).toBe("bottom-up");
  });
  it("clamps counts and keeps at least one tier", () => {
    expect(shorthand(makeTemplate("t", "x", [0, 99], id))).toBe("1,12");
    expect(shorthand(makeTemplate("t", "x", [], id))).toBe("1");
  });
  it("gives every tier and cell a unique id", () => {
    const t = tpl([3, 2, 3]);
    const all = [...t.tiers.map((x) => x.id), ...cellIds(t)];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("labels", () => {
  it("numbers tiers from the bottom by default and cells left to right", () => {
    const l = labelsOf(tpl([2, 1, 1]));
    expect(l.map((x) => x.tier)).toEqual([3, 2, 1]);
    expect(l[0].cells.map((c) => c.cell)).toEqual([1, 2]);
  });
  it("numbers tiers from the top when asked, without changing ids", () => {
    const t = tpl([2, 1, 1]);
    const t2 = setNumbering(t, "top-down");
    expect(labelsOf(t2).map((x) => x.tier)).toEqual([1, 2, 3]);
    expect(cellIds(t2)).toEqual(cellIds(t));
    expect(tierNumber(t2, 0)).toBe(1);
  });
  it("finds a cell by id, and returns null for an unknown id", () => {
    const t = tpl([2, 1, 1]);
    expect(locateCell(t, t.tiers[0].cells[1].id)).toEqual({ tier: 3, cell: 2 });
    expect(locateCell(t, "nope")).toBeNull();
  });
  it("a cell keeps its id when its tier is renumbered by adding a tier", () => {
    const t = tpl([2, 1]);
    const cell = t.tiers[1].cells[0].id;
    expect(locateCell(t, cell)).toEqual({ tier: 1, cell: 1 });
    expect(locateCell(addTier(t, id, 0), cell)).toEqual({ tier: 1, cell: 1 });
    expect(locateCell(addTier(t, id, 2), cell)).toEqual({ tier: 2, cell: 1 }); // new bottom tier pushes it up
  });
});

describe("editing", () => {
  it("setCellCount grows on the right and shrinks from the right, keeping ids", () => {
    const t = tpl([3]);
    const ids = cellIds(t);
    const bigger = setCellCount(t, t.tiers[0].id, 5, id);
    expect(cellIds(bigger).slice(0, 3)).toEqual(ids);
    expect(cellIds(bigger)).toHaveLength(5);
    expect(cellIds(setCellCount(bigger, t.tiers[0].id, 2, id))).toEqual(ids.slice(0, 2));
  });
  it("setCellCount clamps to 1..12 and returns the same object when nothing changes", () => {
    const t = tpl([3]);
    expect(setCellCount(t, t.tiers[0].id, 0, id).tiers[0].cells).toHaveLength(1);
    expect(setCellCount(t, t.tiers[0].id, 99, id).tiers[0].cells).toHaveLength(12);
    expect(setCellCount(t, t.tiers[0].id, 3, id)).toBe(t);
  });
  it("addTier stops at 12 tiers", () => {
    let t = tpl([1]);
    for (let i = 0; i < 20; i++) t = addTier(t, id);
    expect(t.tiers).toHaveLength(12);
  });
  it("removeTier keeps the last tier", () => {
    const t = tpl([1]);
    expect(removeTier(t, t.tiers[0].id)).toBe(t);
    const t2 = tpl([1, 2]);
    expect(removeTier(t2, t2.tiers[0].id).tiers).toHaveLength(1);
  });
  it("moveTier swaps neighbours and ignores the edges", () => {
    const t = tpl([1, 2, 3]);
    const moved = moveTier(t, t.tiers[0].id, 1);
    expect(shorthand(moved)).toBe("2,1,3");
    expect(moveTier(t, t.tiers[0].id, -1)).toBe(t);
    expect(moveTier(t, t.tiers[2].id, 1)).toBe(t);
  });
  it("setName trims and caps the length", () => {
    expect(setName(tpl(), "  A  ").name).toBe("A");
    expect(setName(tpl(), "x".repeat(200)).name).toHaveLength(60);
  });
  it("does not mutate its input", () => {
    const t = tpl([2, 1]);
    const copy = structuredClone(t);
    setCellCount(t, t.tiers[0].id, 4, id);
    moveTier(t, t.tiers[0].id, 1);
    removeTier(t, t.tiers[0].id);
    addTier(t, id);
    expect(t).toEqual(copy);
  });
});

describe("removedCellIds", () => {
  it("lists the cells that disappeared", () => {
    const t = tpl([3, 1]);
    const smaller = setCellCount(t, t.tiers[0].id, 1, id);
    expect(removedCellIds(t, smaller)).toEqual([t.tiers[0].cells[1].id, t.tiers[0].cells[2].id]);
    expect(removedCellIds(t, removeTier(t, t.tiers[1].id))).toEqual([t.tiers[1].cells[0].id]);
    expect(removedCellIds(t, addTier(t, id))).toEqual([]);
  });
});

describe("shorthand", () => {
  it("parses several separators", () => {
    expect(parseShorthand("3,2,3")).toEqual([3, 2, 3]);
    expect(parseShorthand(" 3; 2 ;3 ")).toEqual([3, 2, 3]);
    expect(parseShorthand("2 1 1")).toEqual([2, 1, 1]);
    expect(parseShorthand("2/1/1")).toEqual([2, 1, 1]);
  });
  it("rejects bad input", () => {
    for (const bad of ["", "0", "13", "a,b", "1,,x", "1.5", "-1", "1,2,3,4,5,6,7,8,9,10,11,12,1"]) expect(parseShorthand(bad), bad).toBeNull();
  });
  it("applyCounts keeps the ids of tiers and cells that stay", () => {
    const t = tpl([2, 1, 1]);
    const next = applyCounts(t, [3, 1], id);
    expect(shorthand(next)).toBe("3,1");
    expect(next.tiers[0].id).toBe(t.tiers[0].id);
    expect(cellIds(next).slice(0, 2)).toEqual(t.tiers[0].cells.map((c) => c.id));
    expect(next.tiers[1].cells[0].id).toBe(t.tiers[1].cells[0].id);
    expect(removedCellIds(t, next)).toEqual([t.tiers[2].cells[0].id]);
  });
});

describe("parseTemplate", () => {
  const good = () => JSON.parse(JSON.stringify(tpl([2, 1])));
  it("accepts what it produces", () => {
    const t = good();
    expect(parseTemplate(t)).toEqual(t);
  });
  it("trims the name", () => {
    expect(parseTemplate({ ...good(), name: "  Hi " }).name).toBe("Hi");
  });
  it("rejects bad shapes", () => {
    const g = good();
    for (const bad of [null, "x", {}, { ...g, id: "" }, { ...g, name: 3 }, { ...g, numbering: "sideways" }, { ...g, tiers: [] }, { ...g, tiers: [{ id: "a", cells: [] }] }, { ...g, tiers: [{ id: "a" }] }]) {
      expect(() => parseTemplate(bad)).toThrow(/Invalid template/);
    }
  });
  it("rejects repeated ids", () => {
    const g = good();
    g.tiers[1].cells[0].id = g.tiers[0].cells[0].id;
    expect(() => parseTemplate(g)).toThrow(/repeated/);
  });
  it("rejects too many tiers or cells", () => {
    const g = good();
    g.tiers = Array.from({ length: 13 }, (_, i) => ({ id: `t${i}`, cells: [{ id: `c${i}` }] }));
    expect(() => parseTemplate(g)).toThrow();
    const h = good();
    h.tiers[0].cells = Array.from({ length: 13 }, (_, i) => ({ id: `x${i}` }));
    expect(() => parseTemplate(h)).toThrow();
  });
});
