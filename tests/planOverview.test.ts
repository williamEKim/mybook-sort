import { describe, expect, it } from "vitest";
import { fitLabel, overviewGeometry } from "../src/planOverview";
import type { Floor } from "../src/floorplan/types";

const floor: Floor = {
  id: "f1",
  name: "1F",
  cols: 12,
  rows: 6,
  items: [
    { id: "a", label: "Living room shelf", x: 0, y: 0, w: 2, h: 1, rot: 0, templateId: "t1" },
    { id: "b", label: "Desk", x: 4, y: 2, w: 1, h: 3, rot: 90, templateId: "t1" },
    { id: "c", label: "Plant", x: 8, y: 0, w: 1, h: 1, rot: 0 },
  ],
};

describe("fitLabel", () => {
  it("keeps short text and cuts long text with an ellipsis", () => {
    expect(fitLabel("Desk", 8)).toBe("Desk");
    expect(fitLabel("Living room shelf", 6)).toBe("Livin…");
    expect(fitLabel("abc", 1)).toBe("…");
    expect(fitLabel("abc", 0)).toBe("");
  });
  it("counts characters, not UTF-16 units", () => {
    expect(fitLabel("거실책장입니다", 4)).toBe("거실책…");
  });
});

describe("overviewGeometry", () => {
  const g = overviewGeometry(floor, new Map([["a", 12]]), new Set(["a", "b"]));
  it("sizes the canvas and places rotated items by their footprint", () => {
    expect(g.width).toBe(480);
    expect(g.height).toBe(160); // 3 rows used + 1 of air; the canvas has 6
    const b = g.items.find((i) => i.id === "b")!;
    expect([b.x, b.y, b.w, b.h]).toEqual([160, 80, 120, 40]);
  });
  it("carries counts and which bookcases can be opened", () => {
    expect(g.items.map((i) => [i.id, i.count, i.open])).toEqual([["a", 12, true], ["b", 0, true], ["c", 0, false]]);
  });
  it("shortens a label that does not fit its rectangle", () => {
    expect(g.items[0].label.length).toBeLessThanOrEqual("Living room shelf".length);
    expect(g.items[0].label.endsWith("…")).toBe(true);
  });
});
