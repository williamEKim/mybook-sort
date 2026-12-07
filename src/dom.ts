// DOM helpers shared by main.ts and the modules split out of it.

import type { Range } from "./search";

export function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
}

type Child = Node | string | null | undefined;
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of children) if (c != null) el.append(c);
  return el;
}

function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/** Writes `text` into `el`, wrapping highlight ranges in <mark>. Uses text nodes only (no innerHTML). */
export function setHighlighted(el: HTMLElement, text: string, ranges: Range[] = []): HTMLElement {
  el.textContent = "";
  let pos = 0;
  for (const [s, e] of mergeRanges(ranges)) {
    if (s > pos) el.append(text.slice(pos, s));
    el.append(h("mark", {}, text.slice(s, e)));
    pos = e;
  }
  if (pos < text.length) el.append(text.slice(pos));
  return el;
}

export const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
