import { findPlace } from "./places";
import { whereGeometry, copyLetter, UNIT } from "./where";
import { rectOf } from "./floorplan/geometry";
import { placeIcon } from "./icons";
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

  type Entry = { copy: BookCopy; found: NonNullable<ReturnType<typeof findPlace>>; letter: string; label: string };

  /** One plan for all copies on a floor: each bookcase that holds a copy is emphasised and carries its letters. */
  function sharedPlan(floor: Entry["found"]["floor"], entries: Entry[]): SVGSVGElement {
    const first = entries[0];
    const g = whereGeometry(floor, first.found.item, 1);
    const svg = svgEl("svg", { viewBox: `0 0 ${g.width} ${g.height}`, class: "wh-plan", role: "img", "aria-label": floor.name });
    svg.append(svgEl("rect", { x: 0, y: 0, width: g.width, height: g.height, class: "wh-floor" }));
    for (let i = 1; i < g.cols; i++) svg.append(svgEl("line", { x1: i * UNIT, y1: 0, x2: i * UNIT, y2: g.height, class: "wh-grid" }));
    for (let j = 1; j < g.rows; j++) svg.append(svgEl("line", { x1: 0, y1: j * UNIT, x2: g.width, y2: j * UNIT, class: "wh-grid" }));
    const holders = new Map<string, Entry[]>();
    for (const e of entries) holders.set(e.found.item.id, [...(holders.get(e.found.item.id) ?? []), e]);
    for (const it of floor.items) {
      const r = rectOf(it);
      const x = r.x * UNIT;
      const y = r.y * UNIT;
      const w = r.w * UNIT;
      const hgt = r.h * UNIT;
      svg.append(svgEl("rect", { x: x + 2, y: y + 2, width: w - 4, height: hgt - 4, rx: 4, class: holders.has(it.id) ? "wh-target" : "wh-case" }));
    }
    for (const it of floor.items) {
      const list = holders.get(it.id);
      if (!list) continue;
      const r = rectOf(it);
      const text = list.map((e) => e.letter).join(",");
      const size = g.fontSize * 1.1;
      const w = Math.max(size * 1.6, text.length * size * 0.7 + size * 0.8);
      const cx = (r.x + r.w / 2) * UNIT;
      const cy = (r.y + r.h / 2) * UNIT;
      svg.append(svgEl("rect", { x: cx - w / 2, y: cy - size, width: w, height: size * 2, rx: size, class: "wh-callout wh-marker" }));
      svg.append(svgEl("text", { x: cx, y: cy, "font-size": size, class: "wh-text wh-marker-text", "text-anchor": "middle", "dominant-baseline": "central" }, text));
    }
    return svg;
  }

  return (body, book) => {
    body.replaceChildren();
    const layout = deps.layout();
    const found: { copy: BookCopy; found: Entry["found"] }[] = [];
    for (const copy of deps.copiesOf(book.uid)) {
      const f = findPlace(layout, copy.bookcaseUid, copy.cellUid);
      if (f) found.push({ copy, found: f });
    }
    if (!found.length) return false;
    const multi = found.length > 1;
    const entries: Entry[] = found.map((e, i) => ({
      ...e,
      letter: multi ? copyLetter(i) : "",
      label: `${e.found.item.label} · ${t("place.cell", { tier: e.found.tier, cell: e.found.cell })}`,
    }));

    // the place lines: floor · bookcase · cell, with the copy's letter when there are several
    const lines = document.createElement("ul");
    lines.className = "wh-lines";
    for (const e of entries) {
      const li = document.createElement("li");
      li.className = "wh-line";
      const text = `${e.found.floor.name} · ${e.label}`;
      if (multi) {
        const badge = document.createElement("span");
        badge.className = "wh-letter";
        badge.textContent = e.letter;
        li.append(badge);
      }
      const main = document.createElement("span");
      main.className = "wh-line-text";
      main.dataset.copy = text;
      main.append(placeIcon(), ` ${text}`);
      li.append(main);
      if (e.copy.note) {
        const note = document.createElement("span");
        note.className = "hint wh-note";
        note.dataset.copy = e.copy.note;
        note.textContent = e.copy.note;
        li.append(note);
      }
      lines.append(li);
    }
    body.append(lines);

    // one plan (per floor) and the bookcase drawings of the copies on it
    const floors = [...new Map(entries.map((e) => [e.found.floor.id, e.found.floor])).values()];
    const stage = document.createElement("div");
    stage.className = "wh-stage";
    let current = floors[0].id;
    const tabs = document.createElement("div");
    tabs.className = "wh-tabs";
    tabs.setAttribute("role", "tablist");
    const draw = () => {
      stage.replaceChildren();
      const floor = floors.find((f) => f.id === current)!;
      const here = entries.filter((e) => e.found.floor.id === floor.id);
      stage.append(multi ? sharedPlan(floor, here) : planFor(here[0].found, here[0].label));
      for (const e of here) {
        if (multi) {
          const cap = document.createElement("p");
          cap.className = "wh-cap";
          cap.textContent = `${e.letter} · ${e.label}`;
          stage.append(cap);
        }
        stage.append(bookcaseFor(e.found, e.copy.cellUid!));
      }
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.floor === current)));
    };
    if (floors.length > 1) {
      for (const f of floors) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "wh-tab";
        b.setAttribute("role", "tab");
        b.dataset.floor = f.id;
        b.textContent = f.name;
        b.addEventListener("click", () => {
          current = f.id;
          draw();
        });
        tabs.append(b);
      }
      body.append(tabs);
    }
    body.append(stage);
    draw();
    return true;
  };
}
