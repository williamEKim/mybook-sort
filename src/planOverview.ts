import { rectOf } from "./floorplan/geometry";
import type { Floor } from "./floorplan/types";
import { UNIT } from "./where";

// The read-only floor plan at the top of the Places view: every bookcase with its name and how many books
// it holds; tapping a bookcase opens its cells. Geometry is pure (testable); `drawPlanOverview` makes the svg.

const BASE_WIDTH = 480;

export interface OverviewItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Name cut to fit the width of the rectangle. */
  label: string;
  count: number;
  /** Has a bookcase type chosen, so it has cells and can be opened. */
  open: boolean;
}

export interface OverviewGeometry {
  width: number;
  height: number;
  cols: number;
  rows: number;
  fontSize: number;
  items: OverviewItem[];
}

/** Cuts `text` to at most `max` characters, ending with an ellipsis when it was shortened. */
export function fitLabel(text: string, max: number): string {
  const chars = [...text];
  if (chars.length <= max) return text;
  if (max <= 1) return max === 1 ? "…" : "";
  return `${chars.slice(0, max - 1).join("")}…`;
}

/** `counts` is the number of books per bookcase uid; `openable` the uids of bookcases that have cells. */
export function overviewGeometry(floor: Floor, counts: ReadonlyMap<string, number>, openable: ReadonlySet<string>): OverviewGeometry {
  const width = floor.cols * UNIT;
  // Read-only: cut the empty rows below the last bookcase (plus one row of air) so the plan does not push the list off the screen.
  const used = Math.max(0, ...floor.items.map((it) => { const r = rectOf(it); return r.y + r.h; }));
  const rows = Math.max(1, Math.min(floor.rows, used + 1));
  const height = rows * UNIT;
  const k = Math.max(1, width / BASE_WIDTH);
  const fontSize = 13 * k;
  const items = floor.items.map((it) => {
    const r = rectOf(it);
    const w = r.w * UNIT;
    return {
      id: it.id,
      x: r.x * UNIT,
      y: r.y * UNIT,
      w,
      h: r.h * UNIT,
      label: fitLabel(it.label, Math.floor((w - 6 * k) / (fontSize * 0.62))),
      count: counts.get(it.id) ?? 0,
      open: openable.has(it.id),
    };
  });
  return { width, height, cols: floor.cols, rows, fontSize, items };
}

const SVG = "http://www.w3.org/2000/svg";
function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Draws the plan. Each openable bookcase is a `<g data-case="uid" role="button">`. */
export function drawPlanOverview(floor: Floor, counts: ReadonlyMap<string, number>, openable: ReadonlySet<string>): SVGSVGElement {
  const g = overviewGeometry(floor, counts, openable);
  const svg = el("svg", { viewBox: `0 0 ${g.width} ${g.height}`, class: "wh-plan po-plan", role: "group", "aria-label": floor.name });
  svg.append(el("rect", { x: 0, y: 0, width: g.width, height: g.height, class: "wh-floor" }));
  for (let i = 1; i < g.cols; i++) svg.append(el("line", { x1: i * UNIT, y1: 0, x2: i * UNIT, y2: g.height, class: "wh-grid" }));
  for (let j = 1; j < g.rows; j++) svg.append(el("line", { x1: 0, y1: j * UNIT, x2: g.width, y2: j * UNIT, class: "wh-grid" }));
  for (const it of g.items) {
    const grp = el("g", { class: `po-case${it.open ? " po-open" : ""}${it.count ? " po-has" : ""}` });
    if (it.open) {
      grp.setAttribute("data-case", it.id);
      grp.setAttribute("role", "button");
      grp.setAttribute("tabindex", "0");
      grp.setAttribute("aria-label", `${it.label} ${it.count}`);
    }
    grp.append(el("rect", { x: it.x + 2, y: it.y + 2, width: it.w - 4, height: it.h - 4, rx: 4, class: "po-rect" }));
    const cx = it.x + it.w / 2;
    const cy = it.y + it.h / 2;
    grp.append(el("text", { x: cx, y: cy - g.fontSize * 0.55, "font-size": g.fontSize, class: "po-label", "text-anchor": "middle", "dominant-baseline": "central" }, it.label));
    grp.append(el("text", { x: cx, y: cy + g.fontSize * 0.75, "font-size": g.fontSize * 1.1, class: "po-count", "text-anchor": "middle", "dominant-baseline": "central" }, String(it.count)));
    svg.append(grp);
  }
  return svg;
}
