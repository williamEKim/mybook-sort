import { rectOf } from "./floorplan/geometry";
import type { Floor, FloorItem } from "./floorplan/types";

// Geometry of the "where is it" picture: the floor plan with every bookcase, the one holding the book
// emphasised, and a label above it saying which cell. Pure numbers, so it can be tested; the dialog draws it.

export const UNIT = 40; // svg units per grid cell
const BASE_WIDTH = 480; // plans wider than this get larger text so it stays readable when scaled down

export interface WhereRect {
  x: number;
  y: number;
  w: number;
  h: number;
  target: boolean;
}

export interface WhereGeometry {
  width: number;
  height: number;
  cols: number;
  rows: number;
  rects: WhereRect[];
  /** Text size in svg units. */
  fontSize: number;
  callout: { x: number; y: number; w: number; h: number; cx: number; cy: number };
}

/** `textLength` is the label's length in characters. The callout sits above the bookcase, or below when there is no room. */
export function whereGeometry(floor: Floor, target: FloorItem, textLength: number): WhereGeometry {
  const width = floor.cols * UNIT;
  const height = floor.rows * UNIT;
  const k = Math.max(1, width / BASE_WIDTH);
  const fontSize = 15 * k;
  const rects = floor.items.map((it) => {
    const r = rectOf(it);
    return { x: r.x * UNIT, y: r.y * UNIT, w: r.w * UNIT, h: r.h * UNIT, target: it.id === target.id };
  });
  const t = rects.find((r) => r.target) ?? { x: 0, y: 0, w: 0, h: 0, target: true };
  const w = Math.min(width, textLength * fontSize * 0.62 + 20 * k);
  const h = fontSize * 1.9;
  const cx = t.x + t.w / 2;
  const x = Math.min(Math.max(cx - w / 2, 0), Math.max(0, width - w));
  const gap = 8 * k;
  const above = t.y - gap - h;
  const y = above >= 0 ? above : Math.min(t.y + t.h + gap, Math.max(0, height - h));
  return { width, height, cols: floor.cols, rows: floor.rows, rects, fontSize, callout: { x, y, w, h, cx, cy: above >= 0 ? y + h : y } };
}

/** Marker for the n-th copy of a book on the shared plan: A, B, … Z, then numbers. */
export function copyLetter(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
}
