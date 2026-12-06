// The search box placeholder, fitted to the box width (moved out of main.ts unchanged).

import { $ } from "./dom";
import { t } from "./i18n";

// Pick a search placeholder that fits the box: full tip, else short label, else the short label cut
// at a character boundary and closed with a single "…" (never a dangling fragment after it).
let phCanvas: CanvasRenderingContext2D | null = null;
export function fitSearchPlaceholder() {
  const el = $<HTMLInputElement>("search");
  const cs = getComputedStyle(el);
  const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
  const full = t("search.placeholder").replace(/\s+/g, " ");
  const short = t("search.placeholder.short");
  if (avail <= 0) {
    el.placeholder = full;
    return;
  }
  phCanvas ??= document.createElement("canvas").getContext("2d");
  const ctx = phCanvas;
  if (!ctx) {
    el.placeholder = short;
    return;
  }
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const fits = (s: string) => ctx.measureText(s).width <= avail;
  if (fits(full)) el.placeholder = full;
  else if (fits(short)) el.placeholder = short;
  else {
    // Prefer cutting at a word boundary ("Search title, author,…"); fall back to characters.
    const closed = (s: string) => s.replace(/[\s,.;:、，]+$/, "") + "…";
    const words = short.replace(/…$/, "").trim().split(" ");
    while (words.length > 1 && !fits(closed(words.join(" ")))) words.pop();
    let out = closed(words.join(" "));
    if (!fits(out)) {
      const chars = Array.from(words[0]);
      while (chars.length > 1 && !fits(closed(chars.join("")))) chars.pop();
      out = closed(chars.join(""));
    }
    el.placeholder = out;
  }
}
