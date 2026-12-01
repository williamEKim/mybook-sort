import { MAX_CANVAS, MAX_LABEL, MIN_CANVAS, type Floor, type FloorItem } from "./types";

// Pure functions only (no DOM, no storage) so every rule can be unit-tested.

export interface Size { w: number; h: number }
export interface Rect { x: number; y: number; w: number; h: number }
/** Which edges a resize drag moves, e.g. "se" moves the right and bottom edges. */
export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** The size an item occupies on the plan, after rotation. */
export function footprint(item: Pick<FloorItem, "w" | "h" | "rot">): Size {
  return item.rot === 90 ? { w: item.h, h: item.w } : { w: item.w, h: item.h };
}

export function rectOf(item: FloorItem): Rect {
  const f = footprint(item);
  return { x: item.x, y: item.y, w: f.w, h: f.h };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

/** Moves the item to (x, y), keeping it fully inside the canvas. */
export function moveTo(item: FloorItem, x: number, y: number, cols: number, rows: number): FloorItem {
  const f = footprint(item);
  return { ...item, x: clamp(Math.round(x), 0, Math.max(0, cols - f.w)), y: clamp(Math.round(y), 0, Math.max(0, rows - f.h)) };
}

/** Moves the item by (dx, dy) cells. */
export function moveBy(item: FloorItem, dx: number, dy: number, cols: number, rows: number): FloorItem {
  return moveTo(item, item.x + Math.round(dx), item.y + Math.round(dy), cols, rows);
}

/**
 * Resizes by dragging a handle by (dx, dy) cells, from the item's current rectangle. The footprint never
 * gets smaller than 1x1 or leaves the canvas; the opposite edge stays where it is. The unrotated w/h are
 * updated so that the displayed footprint matches.
 */
export function resize(item: FloorItem, handle: Handle, dx: number, dy: number, cols: number, rows: number): FloorItem {
  const r = rectOf(item);
  let left = r.x;
  let top = r.y;
  let right = r.x + r.w;
  let bottom = r.y + r.h;
  const mx = Math.round(dx);
  const my = Math.round(dy);
  if (handle.includes("e")) right = clamp(right + mx, left + 1, cols);
  if (handle.includes("w")) left = clamp(left + mx, 0, right - 1);
  if (handle.includes("s")) bottom = clamp(bottom + my, top + 1, rows);
  if (handle.includes("n")) top = clamp(top + my, 0, bottom - 1);
  return withFootprint(item, left, top, right - left, bottom - top);
}

/** Sets x, y and the displayed footprint at once (used by the numeric inputs), clamped to the canvas. */
export function setRect(item: FloorItem, rect: Rect, cols: number, rows: number): FloorItem {
  const w = clamp(Math.round(rect.w), 1, cols);
  const h = clamp(Math.round(rect.h), 1, rows);
  const x = clamp(Math.round(rect.x), 0, cols - w);
  const y = clamp(Math.round(rect.y), 0, rows - h);
  return withFootprint(item, x, y, w, h);
}

function withFootprint(item: FloorItem, x: number, y: number, w: number, h: number): FloorItem {
  return item.rot === 90 ? { ...item, x, y, w: h, h: w } : { ...item, x, y, w, h };
}

/** Rotates by 90 degrees around the top-left corner. If it would not fit on the canvas, it is left unchanged. */
export function rotate(item: FloorItem, cols: number, rows: number): FloorItem {
  const next: FloorItem = { ...item, rot: item.rot === 90 ? 0 : 90 };
  const f = footprint(next);
  if (f.w > cols || f.h > rows) return item;
  return moveTo(next, next.x, next.y, cols, rows);
}

/** True if the two rectangles share area. Rectangles that only touch along an edge do not overlap. */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Ids of every item that overlaps at least one other item (a warning, not an error). */
export function overlappingIds(items: readonly FloorItem[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (rectsOverlap(rectOf(items[i]), rectOf(items[j]))) {
        out.add(items[i].id);
        out.add(items[j].id);
      }
    }
  }
  return out;
}

/** First free spot (left to right, top to bottom) for a w x h item, or null if the canvas has no room. */
export function findFreeSpot(items: readonly FloorItem[], w: number, h: number, cols: number, rows: number): { x: number; y: number } | null {
  const rects = items.map(rectOf);
  for (let y = 0; y + h <= rows; y++) {
    for (let x = 0; x + w <= cols; x++) {
      const cand = { x, y, w, h };
      if (!rects.some((r) => rectsOverlap(cand, r))) return { x, y };
    }
  }
  return null;
}

/**
 * Adds a new item at the first free spot (or the top-left corner if there is none, which the overlap
 * warning then shows). The caller supplies the id.
 */
export function addItem(floor: Floor, id: string, label: string, w: number, h: number): Floor {
  const cw = clamp(Math.round(w), 1, floor.cols);
  const ch = clamp(Math.round(h), 1, floor.rows);
  const spot = findFreeSpot(floor.items, cw, ch, floor.cols, floor.rows) ?? { x: 0, y: 0 };
  return { ...floor, items: [...floor.items, { id, label: label.slice(0, MAX_LABEL), x: spot.x, y: spot.y, w: cw, h: ch, rot: 0 }] };
}

/** Sets (or, with null, clears) the bookcase type of one item. */
export function setItemTemplate(item: FloorItem, templateId: string | null): FloorItem {
  const { templateId: _old, ...rest } = item;
  return templateId ? { ...rest, templateId } : rest;
}

/** Forgets a deleted bookcase type on every item that used it. Returns the same object when nothing used it. */
export function clearTemplate(floor: Floor, templateId: string): Floor {
  if (!floor.items.some((i) => i.templateId === templateId)) return floor;
  return { ...floor, items: floor.items.map((i) => (i.templateId === templateId ? setItemTemplate(i, null) : i)) };
}

/** Number of items per bookcase type id (items without a type are not counted). */
export function countByTemplate(floors: Floor[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of floors) for (const i of f.items) if (i.templateId) out[i.templateId] = (out[i.templateId] ?? 0) + 1;
  return out;
}

export function removeItem(floor: Floor, id: string): Floor {
  return { ...floor, items: floor.items.filter((i) => i.id !== id) };
}

export function replaceItem(floor: Floor, next: FloorItem): Floor {
  return { ...floor, items: floor.items.map((i) => (i.id === next.id ? next : i)) };
}

/**
 * Changes the canvas size. Items that no longer fit are pulled back inside (and shrunk if they are
 * bigger than the new canvas); nothing is deleted.
 */
export function resizeCanvas(floor: Floor, cols: number, rows: number): Floor {
  const c = clamp(Math.round(cols), MIN_CANVAS, MAX_CANVAS);
  const r = clamp(Math.round(rows), MIN_CANVAS, MAX_CANVAS);
  const items = floor.items.map((item) => {
    const f = footprint(item);
    const w = Math.min(f.w, c);
    const h = Math.min(f.h, r);
    return setRect(item, { x: item.x, y: item.y, w, h }, c, r);
  });
  return { ...floor, cols: c, rows: r, items };
}

/**
 * Validates data that came from storage or an import. Throws on anything unusable, otherwise returns a
 * clean Floor (labels trimmed, numbers kept as integers). Does not repair geometry: out-of-range values
 * are an error rather than silently moved.
 */
export function parseFloor(input: unknown): Floor {
  if (!isObj(input)) throw new Error("floor must be an object");
  const { id, name, cols, rows, items } = input;
  if (typeof id !== "string" || !id) throw new Error("floor.id must be a non-empty string");
  if (typeof name !== "string") throw new Error("floor.name must be a string");
  if (!isInt(cols) || cols < MIN_CANVAS || cols > MAX_CANVAS) throw new Error("floor.cols out of range");
  if (!isInt(rows) || rows < MIN_CANVAS || rows > MAX_CANVAS) throw new Error("floor.rows out of range");
  if (!Array.isArray(items)) throw new Error("floor.items must be an array");
  const seen = new Set<string>();
  const out: FloorItem[] = items.map((raw, n) => {
    if (!isObj(raw)) throw new Error(`items[${n}] must be an object`);
    const { id: iid, label, x, y, w, h, rot } = raw;
    if (typeof iid !== "string" || !iid) throw new Error(`items[${n}].id must be a non-empty string`);
    if (seen.has(iid)) throw new Error(`duplicate item id ${iid}`);
    seen.add(iid);
    if (typeof label !== "string") throw new Error(`items[${n}].label must be a string`);
    if (!isInt(x) || !isInt(y) || !isInt(w) || !isInt(h)) throw new Error(`items[${n}] x, y, w, h must be integers`);
    if (w < 1 || h < 1) throw new Error(`items[${n}] size must be at least 1`);
    if (rot !== 0 && rot !== 90) throw new Error(`items[${n}].rot must be 0 or 90`);
    const f = footprint({ w, h, rot });
    if (x < 0 || y < 0 || x + f.w > cols || y + f.h > rows) throw new Error(`items[${n}] is outside the canvas`);
    const { templateId } = raw;
    if (templateId !== undefined && templateId !== null && (typeof templateId !== "string" || !templateId || templateId.length > 100)) throw new Error(`items[${n}].templateId must be a non-empty string`);
    const base: FloorItem = { id: iid, label: label.trim().slice(0, MAX_LABEL), x, y, w, h, rot };
    return typeof templateId === "string" ? { ...base, templateId } : base;
  });
  return { id, name: name.trim().slice(0, MAX_LABEL), cols, rows, items: out };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isInt(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v);
}
