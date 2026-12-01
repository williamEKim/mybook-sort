import { describe, expect, it } from "vitest";
import { makeTemplate } from "../src/bookcase/model";
import { cellOptions, firstCopyByBook, groupByPlace, listBookcases, placeText, usageByCell } from "../src/places";
import type { BookCopy, Layout } from "../src/types";

let n = 0;
const tpl = makeTemplate("t1", "Case", [2, 1], () => `c${++n}`); // tiers top to bottom: c1,c2 / c3 ; bottom-up
const layout: Layout = {
  templates: [tpl],
  floors: [{ id: "f1", name: "1F", cols: 12, rows: 14, items: [
    { id: "a", label: "A", x: 0, y: 0, w: 2, h: 1, rot: 0, templateId: "t1" },
    { id: "b", label: "B", x: 4, y: 0, w: 2, h: 1, rot: 0 },
    { id: "c", label: "C", x: 7, y: 0, w: 2, h: 1, rot: 0, templateId: "gone" },
  ] }],
};
const c1 = tpl.tiers[0].cells[0].id;
const cp = (uid: string, book: string, cell: string | null): BookCopy => ({ uid, bookUid: book, bookcaseUid: cell ? "a" : null, cellUid: cell, note: "", createdAt: 0, updatedAt: 0 });

describe("places", () => {
  it("lists only bookcases whose type exists", () => {
    expect(listBookcases(layout).map((b) => b.uid)).toEqual(["a"]);
  });
  it("numbers cells bottom-up, top shelf first", () => {
    const ids = tpl.tiers.flatMap((t) => t.cells.map((c) => c.id));
    expect(cellOptions(tpl).map((c) => [c.id, c.tier, c.cell])).toEqual([[ids[0], 2, 1], [ids[1], 2, 2], [ids[2], 1, 1]]);
  });
  it("prints a place, or null when it is gone", () => {
    const f = (t: number, c: number) => `T${t}C${c}`;
    expect(placeText(layout, "a", tpl.tiers[1].cells[0].id, f)).toBe("1F · A · T1C1");
    expect(placeText(layout, "a", "zzz", f)).toBeNull();
    expect(placeText(layout, null, null, f)).toBeNull();
  });
  it("counts copies per cell and picks the first copy per book", () => {
    const cs = [cp("x1", "b1", c1), cp("x2", "b1", null), cp("x3", "b2", c1)];
    expect(usageByCell(cs)).toEqual({ [c1]: 2 });
    expect(firstCopyByBook(cs).get("b1")?.uid).toBe("x1");
  });
  it("groups books by bookcase, tier and cell, and lists the rest as unplaced", () => {
    const cs = [cp("x1", "b1", c1), cp("x2", "b2", c1), cp("x3", "b3", null)];
    const { groups, unplaced } = groupByPlace(layout, cs, new Set(["b1", "b2", "b3", "b4"]));
    expect(groups).toHaveLength(1);
    expect(groups[0].uid).toBe("a");
    expect(groups[0].tiers[0].cells[0]).toMatchObject({ id: c1, bookUids: ["b1", "b2"] });
    expect(unplaced).toEqual(["b3", "b4"]);
  });
});

import { findPlace } from "../src/places";
import { whereGeometry, UNIT } from "../src/where";

describe("findPlace / whereGeometry", () => {
  it("finds floor, bookcase and numbers of a place", () => {
    const f = findPlace(layout, "a", tpl.tiers[1].cells[0].id);
    expect(f?.floor.id).toBe("f1");
    expect(f?.item.id).toBe("a");
    expect([f?.tier, f?.cell]).toEqual([1, 1]);
    expect(findPlace(layout, "b", c1)).toBeNull(); // bookcase without a type
    expect(findPlace(layout, "a", "zzz")).toBeNull();
  });
  it("marks the target and puts the callout above it, or below at the top edge", () => {
    const floor = layout.floors[0]; // item a is at y 0: no room above
    const g = whereGeometry(floor, floor.items[0], 20);
    expect(g.rects.filter((r) => r.target)).toHaveLength(1);
    expect(g.callout.y).toBeGreaterThanOrEqual(UNIT); // below the bookcase
    const lower = { ...floor, items: [{ ...floor.items[0], y: 6 }] };
    const g2 = whereGeometry(lower, lower.items[0], 20);
    expect(g2.callout.y + g2.callout.h).toBeLessThan(6 * UNIT);
  });
  it("keeps the callout inside the plan", () => {
    const floor = { ...layout.floors[0], items: [{ ...layout.floors[0].items[0], x: 11, y: 5 }] };
    const g = whereGeometry(floor, floor.items[0], 30);
    expect(g.callout.x + g.callout.w).toBeLessThanOrEqual(g.width);
    expect(g.callout.x).toBeGreaterThanOrEqual(0);
  });
});
