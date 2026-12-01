import { findPlace } from "./places";
import { whereGeometry, UNIT } from "./where";
import type { Book, BookCopy, Layout } from "./types";

// "Where is it" section of the book details: for each place of a book, the floor plan with its bookcase emphasised
// and the cell written above it, plus the bookcase itself with that cell marked.

export interface WhereDeps {
  t(key: string, vars?: Record<string, string | number>): string;
  layout(): Layout;
  copiesOf(bookUid: string): BookCopy[];
}

const SVG = "http://www.w3.org/2000/svg";

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Returns a function that fills a container with the book's places; it resolves to false when the book has none. */
export function setupWhere(deps: WhereDeps): (body: HTMLElement, book: Book) => boolean {
  const { t } = deps;
  function planFor(found: NonNullable<ReturnType<typeof findPlace>>, label: string): SVGSVGElement {
    const g = whereGeometry(found.floor, found.item, label.length);
    const svg = svgEl("svg", { viewBox: `0 0 ${g.width} ${g.height}`, class: "wh-plan", role: "img", "aria-label": `${found.floor.name}: ${label}` });
    svg.append(svgEl("rect", { x: 0, y: 0, width: g.width, height: g.height, class: "wh-floor" }));
    for (let i = 1; i < g.cols; i++) svg.append(svgEl("line", { x1: i * UNIT, y1: 0, x2: i * UNIT, y2: g.height, class: "wh-grid" }));
    for (let j = 1; j < g.rows; j++) svg.append(svgEl("line", { x1: 0, y1: j * UNIT, x2: g.width, y2: j * UNIT, class: "wh-grid" }));
    for (const r of g.rects.filter((x) => !x.target)) svg.append(svgEl("rect", { x: r.x + 2, y: r.y + 2, width: r.w - 4, height: r.h - 4, rx: 4, class: "wh-case" }));
    for (const r of g.rects.filter((x) => x.target)) svg.append(svgEl("rect", { x: r.x + 2, y: r.y + 2, width: r.w - 4, height: r.h - 4, rx: 4, class: "wh-target" }));
    const c = g.callout;
    svg.append(svgEl("line", { x1: c.cx, y1: c.cy, x2: c.cx, y2: c.cy < g.rects.find((r) => r.target)!.y ? g.rects.find((r) => r.target)!.y : c.cy, class: "wh-leader" }));
    svg.append(svgEl("rect", { x: c.x, y: c.y, width: c.w, height: c.h, rx: c.h / 2, class: "wh-callout" }));
    svg.append(svgEl("text", { x: c.x + c.w / 2, y: c.y + c.h / 2, "font-size": g.fontSize, class: "wh-text", "text-anchor": "middle", "dominant-baseline": "central" }, label));
    return svg;
  }

  function bookcaseFor(found: NonNullable<ReturnType<typeof findPlace>>, cellId: string): HTMLElement {
    const tpl = found.template;
    const box = document.createElement("div");
    box.className = "wh-bookcase";
    tpl.tiers.forEach((tier, i) => {
      const number = tpl.numbering === "bottom-up" ? tpl.tiers.length - i : i + 1;
      const row = document.createElement("div");
      row.className = "wh-tier";
      const name = document.createElement("span");
      name.className = "wh-tier-no";
      name.textContent = t("places.tier", { tier: number });
      row.append(name);
      tier.cells.forEach((cell, j) => {
        const el = document.createElement("span");
        el.className = `wh-cell${cell.id === cellId ? " wh-here" : ""}`;
        el.textContent = String(j + 1);
        row.append(el);
      });
      box.append(row);
    });
    return box;
  }

  return (body, book) => {
    body.replaceChildren();
    const layout = deps.layout();
    let any = false;
    for (const copy of deps.copiesOf(book.uid)) {
      const found = findPlace(layout, copy.bookcaseUid, copy.cellUid);
      if (!found) continue;
      any = true;
      const label = `${found.item.label} · ${t("place.cell", { tier: found.tier, cell: found.cell })}`;
      const sec = document.createElement("section");
      sec.className = "wh-sec";
      const h3 = document.createElement("h3");
      h3.textContent = `${t("where.title")}: ${found.floor.name} · ${label}`;
      sec.append(h3, planFor(found, label), bookcaseFor(found, copy.cellUid!));
      if (copy.note) {
        const note = document.createElement("p");
        note.className = "hint";
        note.textContent = copy.note;
        sec.append(note);
      }
      body.append(sec);
    }
    return any;
  };
}
