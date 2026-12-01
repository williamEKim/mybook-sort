import { describe, expect, it } from "vitest";
import {
  addItem, clearTemplate, countByTemplate, setItemTemplate, findFreeSpot, footprint, moveBy, moveTo, overlappingIds, parseFloor, rectsOverlap, removeItem, replaceItem,
  resize, resizeCanvas, rotate, setRect,
} from "../src/floorplan/geometry";
import type { Floor, FloorItem } from "../src/floorplan/types";

const item = (over: Partial<FloorItem> = {}): FloorItem => ({ id: "a", label: "A", x: 2, y: 2, w: 3, h: 1, rot: 0, ...over });
const floor = (items: FloorItem[] = []): Floor => ({ id: "f1", name: "1F", cols: 10, rows: 8, items });

describe("footprint and rotation", () => {
  it("swaps w and h at 90 degrees", () => {
    expect(footprint(item())).toEqual({ w: 3, h: 1 });
    expect(footprint(item({ rot: 90 }))).toEqual({ w: 1, h: 3 });
  });
  it("rotates and keeps the item inside the canvas", () => {
    const r = rotate(item({ x: 8, y: 6, w: 2, h: 1 }), 10, 8); // 2x1 at the bottom-right corner
    expect(r.rot).toBe(90);
    expect(footprint(r)).toEqual({ w: 1, h: 2 });
    expect(r.x + 1).toBeLessThanOrEqual(10);
    expect(r.y + 2).toBeLessThanOrEqual(8);
  });
  it("pulls a rotated item back inside when the new footprint would overflow", () => {
    const r = rotate(item({ x: 9, y: 0, w: 1, h: 3 }), 10, 8); // 1 wide, 3 tall at the right edge -> 3 wide, 1 tall
    expect(footprint(r)).toEqual({ w: 3, h: 1 });
    expect(r).toMatchObject({ x: 7, y: 0 });
  });
  it("refuses to rotate when the rotated item cannot fit at all", () => {
    const tall = item({ x: 0, y: 0, w: 1, h: 8 });
    expect(rotate(tall, 6, 8)).toBe(tall); // 8 wide does not fit a 6-column canvas
  });
});

describe("move", () => {
  it("clamps to the canvas", () => {
    expect(moveTo(item(), -5, -5, 10, 8)).toMatchObject({ x: 0, y: 0 });
    expect(moveTo(item(), 99, 99, 10, 8)).toMatchObject({ x: 7, y: 7 });
    expect(moveBy(item(), 2, 1, 10, 8)).toMatchObject({ x: 4, y: 3 });
  });
  it("uses the rotated footprint for the right and bottom limit", () => {
    expect(moveTo(item({ rot: 90 }), 99, 99, 10, 8)).toMatchObject({ x: 9, y: 5 });
  });
  it("rounds fractional drags to whole cells", () => {
    expect(moveBy(item(), 0.4, 0.6, 10, 8)).toMatchObject({ x: 2, y: 3 });
  });
});

describe("resize", () => {
  it("grows from the south-east corner and keeps the top-left fixed", () => {
    expect(resize(item(), "se", 2, 1, 10, 8)).toMatchObject({ x: 2, y: 2, w: 5, h: 2 });
  });
  it("shrinking from the west keeps the right edge fixed", () => {
    expect(resize(item(), "w", 1, 0, 10, 8)).toMatchObject({ x: 3, w: 2 });
  });
  it("never goes below 1x1", () => {
    expect(resize(item(), "se", -9, -9, 10, 8)).toMatchObject({ w: 1, h: 1 });
    expect(resize(item(), "nw", 9, 9, 10, 8)).toMatchObject({ w: 1, h: 1, x: 4, y: 2 });
  });
  it("stops at the canvas edges", () => {
    expect(resize(item(), "se", 99, 99, 10, 8)).toMatchObject({ x: 2, y: 2, w: 8, h: 6 });
    expect(resize(item(), "nw", -99, -99, 10, 8)).toMatchObject({ x: 0, y: 0, w: 5, h: 3 });
  });
  it("stores unrotated sizes correctly for a rotated item", () => {
    const rotated = item({ rot: 90 }); // shows as 1 wide, 3 tall
    const r = resize(rotated, "se", 1, 0, 10, 8); // displayed width 1 -> 2
    expect(footprint(r)).toEqual({ w: 2, h: 3 });
    expect(r).toMatchObject({ rot: 90, w: 3, h: 2 });
  });
});

describe("setRect", () => {
  it("clamps size and position", () => {
    expect(setRect(item(), { x: 9, y: 9, w: 4, h: 3 }, 10, 8)).toMatchObject({ x: 6, y: 5, w: 4, h: 3 });
    expect(setRect(item(), { x: 0, y: 0, w: 99, h: 0 }, 10, 8)).toMatchObject({ w: 10, h: 1 });
  });
  it("maps the displayed footprint back for rotated items", () => {
    expect(setRect(item({ rot: 90 }), { x: 0, y: 0, w: 2, h: 5 }, 10, 8)).toMatchObject({ w: 5, h: 2, rot: 90 });
  });
});

describe("overlap", () => {
  it("touching edges do not overlap, shared area does", () => {
    expect(rectsOverlap({ x: 0, y: 0, w: 2, h: 2 }, { x: 2, y: 0, w: 2, h: 2 })).toBe(false);
    expect(rectsOverlap({ x: 0, y: 0, w: 2, h: 2 }, { x: 1, y: 1, w: 2, h: 2 })).toBe(true);
  });
  it("reports every involved item", () => {
    const a = item({ id: "a", x: 0, y: 0, w: 2, h: 2 });
    const b = item({ id: "b", x: 1, y: 1, w: 2, h: 2 });
    const c = item({ id: "c", x: 5, y: 5, w: 1, h: 1 });
    expect([...overlappingIds([a, b, c])].sort()).toEqual(["a", "b"]);
  });
  it("accounts for rotation", () => {
    const a = item({ id: "a", x: 0, y: 0, w: 3, h: 1 }); // 3x1
    const b = item({ id: "b", x: 0, y: 2, w: 1, h: 1 });
    expect(overlappingIds([a, b]).size).toBe(0);
    expect(overlappingIds([{ ...a, rot: 90 }, b]).size).toBe(2); // now 1x3 and reaches y=2
  });
});

describe("add, remove, replace", () => {
  it("places a new item in the first free spot", () => {
    const f = addItem(floor([item({ id: "a", x: 0, y: 0, w: 3, h: 2 })]), "b", "B", 2, 2);
    expect(f.items[1]).toMatchObject({ id: "b", x: 3, y: 0, w: 2, h: 2, rot: 0 });
  });
  it("falls back to the top-left corner when the canvas is full", () => {
    const full = floor([item({ id: "a", x: 0, y: 0, w: 10, h: 8 })]);
    const f = addItem(full, "b", "B", 2, 2);
    expect(f.items[1]).toMatchObject({ x: 0, y: 0 });
    expect(overlappingIds(f.items).size).toBe(2);
    expect(findFreeSpot(full.items, 2, 2, 10, 8)).toBeNull();
  });
  it("clamps the new item's size and shortens long labels", () => {
    const f = addItem(floor(), "b", "x".repeat(200), 99, 99);
    expect(f.items[0]).toMatchObject({ w: 10, h: 8 });
    expect(f.items[0].label.length).toBe(60);
  });
  it("removes and replaces by id without touching the others", () => {
    const f = floor([item({ id: "a" }), item({ id: "b", x: 6, y: 6 })]);
    expect(removeItem(f, "a").items.map((i) => i.id)).toEqual(["b"]);
    expect(replaceItem(f, item({ id: "b", x: 1, y: 1 })).items[1]).toMatchObject({ x: 1, y: 1 });
    expect(f.items[1]).toMatchObject({ x: 6, y: 6 }); // input not mutated
  });
});

describe("resizeCanvas", () => {
  it("keeps every item and pulls them back inside a smaller canvas", () => {
    const f = floor([item({ id: "a", x: 8, y: 6, w: 2, h: 2 })]);
    const g = resizeCanvas(f, 6, 5);
    expect(g.items).toHaveLength(1);
    expect(g.items[0]).toMatchObject({ x: 4, y: 3, w: 2, h: 2 });
  });
  it("shrinks items that are bigger than the new canvas", () => {
    const g = resizeCanvas(floor([item({ id: "a", x: 0, y: 0, w: 9, h: 2 })]), 5, 5);
    expect(g.items[0]).toMatchObject({ w: 5, h: 2 });
  });
  it("limits the canvas to the allowed range", () => {
    const g = resizeCanvas(floor(), 1, 999);
    expect([g.cols, g.rows]).toEqual([4, 60]);
  });
});

describe("parseFloor", () => {
  const good = { id: "f1", name: " 1F ", cols: 10, rows: 8, items: [{ id: "a", label: " Case A ", x: 0, y: 0, w: 2, h: 1, rot: 0 }] };
  it("accepts valid data and trims text", () => {
    expect(parseFloor(good)).toMatchObject({ name: "1F", items: [{ label: "Case A" }] });
  });
  it("round-trips through JSON", () => {
    const f = parseFloor(good);
    expect(parseFloor(JSON.parse(JSON.stringify(f)))).toEqual(f);
  });
  it.each([
    ["not an object", 5],
    ["missing id", { ...good, id: "" }],
    ["canvas too small", { ...good, cols: 2 }],
    ["canvas not an integer", { ...good, rows: 8.5 }],
    ["items not an array", { ...good, items: {} }],
    ["duplicate ids", { ...good, items: [good.items[0], good.items[0]] }],
    ["non-integer geometry", { ...good, items: [{ ...good.items[0], x: 0.5 }] }],
    ["zero size", { ...good, items: [{ ...good.items[0], w: 0 }] }],
    ["bad rotation", { ...good, items: [{ ...good.items[0], rot: 45 }] }],
    ["outside the canvas", { ...good, items: [{ ...good.items[0], x: 9, w: 2 }] }],
    ["outside after rotation", { ...good, items: [{ ...good.items[0], x: 0, y: 7, w: 1, h: 3, rot: 0 }] }],
  ])("rejects: %s", (_name, bad) => {
    expect(() => parseFloor(bad)).toThrow();
  });
});

describe("bookcase type (templateId)", () => {
  const withTypes = (): Floor => ({ ...floor(), items: [
    { id: "a", label: "A", x: 0, y: 0, w: 2, h: 1, rot: 0, templateId: "t1" },
    { id: "b", label: "B", x: 4, y: 0, w: 2, h: 1, rot: 0 },
    { id: "c", label: "C", x: 0, y: 3, w: 2, h: 1, rot: 0, templateId: "t1" },
  ] });
  it("parseFloor keeps a templateId and treats a missing or null one as not chosen", () => {
    const raw = { id: "f", name: "1F", cols: 10, rows: 8, items: [
      { id: "a", label: "A", x: 0, y: 0, w: 2, h: 1, rot: 0, templateId: "t1" },
      { id: "b", label: "B", x: 4, y: 0, w: 2, h: 1, rot: 0 },
      { id: "c", label: "C", x: 0, y: 3, w: 2, h: 1, rot: 0, templateId: null },
    ] };
    const f = parseFloor(raw);
    expect(f.items[0].templateId).toBe("t1");
    expect(f.items[1]).not.toHaveProperty("templateId");
    expect(f.items[2]).not.toHaveProperty("templateId");
  });
  it("parseFloor rejects a templateId that is not a non-empty string", () => {
    for (const bad of ["", 5, {}, "x".repeat(101)]) {
      expect(() => parseFloor({ id: "f", name: "1F", cols: 10, rows: 8, items: [{ id: "a", label: "A", x: 0, y: 0, w: 2, h: 1, rot: 0, templateId: bad }] })).toThrow(/templateId/);
    }
  });
  it("setItemTemplate sets and clears without touching the rest", () => {
    const it0 = withTypes().items[1];
    const set = setItemTemplate(it0, "t2");
    expect(set).toEqual({ ...it0, templateId: "t2" });
    expect(setItemTemplate(set, null)).toEqual(it0);
    expect(setItemTemplate(set, null)).not.toHaveProperty("templateId");
  });
  it("clearTemplate forgets a deleted type everywhere and keeps the same object when unused", () => {
    const f = withTypes();
    const cleared = clearTemplate(f, "t1");
    expect(cleared.items.every((i) => i.templateId === undefined)).toBe(true);
    expect(cleared.items.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(clearTemplate(f, "nope")).toBe(f);
  });
  it("countByTemplate counts items per type across floors", () => {
    expect(countByTemplate([withTypes(), withTypes()])).toEqual({ t1: 4 });
  });
});
