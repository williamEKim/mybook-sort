// Small inline SVG icons. They use currentColor, so CSS decides the colour (see .ico-* in styles.css).

const SVG = "http://www.w3.org/2000/svg";

function make(cls: string, paths: Record<string, string>[]): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", `ico ${cls}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const attrs of paths) {
    const p = document.createElementNS(SVG, "path");
    for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
    svg.append(p);
  }
  return svg;
}

/** The one line style for every outline icon: 24px box, stroke 2, round caps and joins. */
const LINE = { fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" };

function line(cls: string, ...ds: string[]): SVGSVGElement {
  return make(cls, ds.map((d) => ({ ...LINE, d })));
}

export const plusIcon = () => line("ico-plus", "M12 5V19M5 12H19");
export const minusIcon = () => line("ico-minus", "M5 12H19");
export const closeIcon = () => line("ico-close", "M6 6L18 18M18 6L6 18");
export const arrowUpIcon = () => line("ico-up", "M12 19V5M5 12L12 5L19 12");
export const arrowDownIcon = () => line("ico-down", "M12 5V19M19 12L12 19L5 12");
export const checkIcon = () => line("ico-check", "M5 12.5L9.5 17L19 7");
/** Two overlapping sheets, for "copy". */
export const copyIcon = () => line("ico-copy", "M9 9H19A1 1 0 0 1 20 10V20A1 1 0 0 1 19 21H9A1 1 0 0 1 8 20V10A1 1 0 0 1 9 9Z", "M16 9V5A1 1 0 0 0 15 4H5A1 1 0 0 0 4 5V15A1 1 0 0 0 5 16H8");
export const alertIcon =() => line("ico-alert", "M12 6V13.5M12 18H12.01");
export const searchIcon = () => line("ico-search", "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z", "M20 20L16 16");
export const importIcon = () => line("ico-import", "M12 4V15M7 10L12 15L17 10", "M5 20H19");
/** Open book, for the empty library. */
/** Bin with a lid, for the empty Trash. */
export const trashIcon = () => line("ico-trash", "M4 7H20", "M10 3H14", "M6 7L7 20A1 1 0 0 0 8 21H16A1 1 0 0 0 17 20L18 7", "M10 11V17M14 11V17");
/** Bookcase with three shelves, for the Places tab without a layout. */
export const shelfIcon = () => line("ico-shelf", "M5 3H19V21H5Z", "M5 9H19M5 15H19", "M9 6V9M12 12V15M15 18V21");
export const bookIcon = () => line("ico-book", "M12 7C10.5 5.5 8 5 4 5V18C8 18 10.5 18.5 12 20C13.5 18.5 16 18 20 18V5C16 5 13.5 5.5 12 7Z", "M12 7V20");

/** Tablet, for an e-book row. */
export const tabletIcon = () => line("ico-tablet", "M7 3H17A2 2 0 0 1 19 5V19A2 2 0 0 1 17 21H7A2 2 0 0 1 5 19V5A2 2 0 0 1 7 3Z", "M11 18H13");
/** Page with a folded corner, for an e-document row. */
export const docIcon = () => line("ico-doc", "M14 3H7A2 2 0 0 0 5 5V19A2 2 0 0 0 7 21H17A2 2 0 0 0 19 19V8Z", "M14 3V8H19", "M9 13H15M9 17H15");
/** Vertical "more" dots; a thicker stroke so the dots read at icon size. */
export const moreIcon = () => make("ico-more", [{ ...LINE, "stroke-width": "3", d: "M12 5H12.01M12 12H12.01M12 19H12.01" }]);

/** Bookmark: solid when the book is pinned, outline when it is not. */
export function pinIcon(filled: boolean): SVGSVGElement {
  const d = "M7 3H17V21L12 17L7 21Z";
  return make(filled ? "ico-pin ico-pin-on" : "ico-pin", [{ ...LINE, d, fill: filled ? "currentColor" : "none" }]);
}

/** Map pin (teardrop with a hole), the place marker. */
export function placeIcon(): SVGSVGElement {
  return make("ico-place", [
    {
      d: "M12 2C7.6 2 4 5.4 4 9.7c0 5.6 8 12.3 8 12.3s8-6.7 8-12.3C20 5.4 16.4 2 12 2ZM12 12.8a3.1 3.1 0 1 1 0-6.2 3.1 3.1 0 0 1 0 6.2Z",
      "fill-rule": "evenodd",
      fill: "currentColor",
    },
  ]);
}
