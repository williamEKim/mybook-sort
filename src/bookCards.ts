// List rows, grid cards, generated covers and the ⋮ row menus (moved out of main.ts unchanged).
// Builds DOM only: the pure parts stay in rowView.ts and rowMenu.ts, which never import this module.

import { bookIcon, docIcon, moreIcon, placeIcon, tabletIcon } from "./icons";
import { rowTags, snippetField } from "./rowView";
import { createMenuGroup, placeMenu, type MenuView } from "./rowMenu";
import { coverTone } from "./cover";
import { coverIcon } from "./coverIcon";
import COVER_SPRITE from "../assets/cover-icons.svg?raw";
import { $, h, setHighlighted } from "./dom";
import { t } from "./i18n";
import { isPinned } from "./pin";
import { parseQuery, placeDisplaySnippet, snippet, type Hit, type Range } from "./search";
import { placeSearchText, placeText } from "./places";
import type { Book, BookCopy, Layout } from "./types";

/** The part of main.ts's `state` the rows and cards read (main passes its own state object). */
export interface CardState {
  selecting: boolean;
  selected: Set<number>;
  layout: Layout;
  copiesByBook: Map<string, BookCopy[]>;
  allCopies: BookCopy[];
  query: string;
}

export const cellLabel = (tier: number, cell: number) => t("place.cell", { tier, cell });

const FORMAT_ICONS: Record<string, () => SVGSVGElement> = { physical: bookIcon, ebook: tabletIcon, edoc: docIcon };

/** `#tag` chip with the search highlight moved past the "#". */
function tagChip(tag: string, ranges: Range[] | undefined): HTMLElement {
  return setHighlighted(h("span", { class: "chip" }), `#${tag}`, (ranges ?? []).map(([s, e]): Range => [s + 1, e + 1]));
}

/** One list row (docs/design.md section 4): format icon, title and author, place, two tags, and the ⋮ menu. */
export function renderCard(state: CardState, hit: Hit, inTrash: boolean): HTMLElement {
  const b = hit.book;
  const id = String(b.id);
  const title = setHighlighted(h("h3", { id: `row-title-${id}`, class: "row-title" }), b.title, hit.ranges.title);
  const author = b.author ? setHighlighted(h("span", { class: "author" }), b.author, hit.ranges.author) : h("span", { class: "author unknown" }, t("author.unknown"));
  const main = h("div", { class: "card-main" }, h("div", { class: "row-line" }, title, author));

  const placed = (state.copiesByBook.get(b.uid) ?? [])
    .map((c) => placeText(state.layout, c.bookcaseUid, c.cellUid, cellLabel))
    .filter((x): x is string => !!x);
  if (placed.length) {
    const box = h("div", { class: "places" });
    for (const where of placed) box.append(h("button", { type: "button", class: "place", "data-act": "where", "data-id": id, title: t("where.open") }, placeIcon(), ` ${where}`));
    main.append(box);
  }

  const tags = rowTags(b.tags, hit.tagRanges);
  if (tags.shown.length) {
    const chips = h("div", { class: "chips" });
    for (const i of tags.shown) chips.append(tagChip(b.tags[i], hit.tagRanges[i]));
    if (tags.more) chips.append(h("span", { class: "chip chip-more" }, `+${tags.more}`));
    main.append(chips);
  }

  const line = snippetLine(hit, tags);
  if (line) main.append(line);

  const fmt = formatMark(b);

  if (state.selecting) {
    const on = state.selected.has(b.id);
    const box = h("input", { type: "checkbox", class: "sel-box", "aria-label": t("select.item", { title: b.title }) });
    box.checked = on;
    return h("article", { class: `card row selectable${on ? " selected" : ""}`, "data-id": id }, box, fmt, main);
  }

  return h("article", { class: "card row viewable", "data-id": id }, fmt, main, rowMenuEnd(b, inTrash));
}

/** The one-line search snippet, only when every match is in a field the row or card hides; the full description stays in the book view. */
function snippetLine(hit: Hit, tags: ReturnType<typeof rowTags>): HTMLElement | null {
  const b = hit.book;
  const field = snippetField(hit, tags);
  if (!field) return null;
  const line = h("p", { class: "row-snippet" }, h("span", { class: "row-snippet-label" }, t(`form.${field}`)));
  if (field === "description") {
    const sn = snippet(b.description, hit.ranges.description ?? []);
    line.append(setHighlighted(h("span"), sn.text, sn.ranges));
  } else if (field === "publisher") {
    line.append(setHighlighted(h("span"), b.publisher, hit.ranges.publisher));
  } else {
    for (const i of tags.hiddenMatched) line.append(tagChip(b.tags[i], hit.tagRanges[i]));
  }
  return line;
}

/** Format icon with the format name for screen readers. */
function formatMark(b: Book): HTMLElement {
  const icon = FORMAT_ICONS[b.format ?? ""];
  return h("span", { class: "row-fmt" }, icon ? icon() : null, b.format ? h("span", { class: "sr-only" }, t(`format.${b.format}`)) : null);
}

/** The ⋮ button and its menu, shared by list rows and grid cards. */
function rowMenuEnd(b: Book, inTrash: boolean): HTMLElement {
  const id = String(b.id);
  // The ⋮ menu holds the same data-act buttons the row used to show, so the #list click handler runs them as before.
  const item = (act: string, label: string, cls = "") => h("button", { type: "button", role: "menuitem", tabindex: "-1", class: `row-menu-item${cls}`, "data-act": act, "data-id": id }, label);
  const menu = h("div", { class: "row-menu", id: `row-menu-${id}`, role: "menu", "aria-labelledby": `row-more-${id}`, hidden: "" });
  if (inTrash) {
    menu.append(item("restore", t("action.restore")), item("purge", t("action.deleteForever"), " danger"));
  } else {
    menu.append(item("pin", t(isPinned(b) ? "action.unpin" : "action.pin")), item("edit", t("action.edit")), item("trash", t("action.delete"), " danger"));
  }
  const more = h(
    "button",
    { type: "button", class: "row-more ghost", id: `row-more-${id}`, title: t("action.more"), "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": menu.id, "aria-labelledby": `row-more-label-${id} row-title-${id}` },
    moreIcon(),
    h("span", { class: "sr-only", id: `row-more-label-${id}` }, t("action.more")),
  );
  return h("div", { class: "row-end" }, more, menu);
}

/** The generated cover (design 4.2): a pastel pair picked by uid with title, a thin rule and the author; e-documents get a page. */
function renderCover(b: Book): HTMLElement {
  if (b.format === "edoc") return h("div", { class: "cover doc", "aria-hidden": "true" }, docIcon(), h("span", { class: "cover-title" }, b.title));
  const tone = coverTone(b.uid, `${b.title}\u0000${b.author}`);
  return h("div", { class: `cover tone-${tone}`, "aria-hidden": "true" }, coverIconSvg(coverIcon(b)), h("span", { class: "cover-title" }, b.title), h("span", { class: "cover-author" }, b.author || t("author.unknown")));
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** A `<use>` of one sprite symbol; colour comes from the cover text colour, the symbol's own fill/stroke are left alone. */
function coverIconSvg(id: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "cover-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#${id}`);
  svg.append(use);
  return svg;
}

/**
 * Puts the cover icon sprite (assets/cover-icons.svg, unchanged) into the page once, so `<use href="#cover-…">` works
 * offline and in every webview without fetching. The box is 0×0 instead of display:none, which some WebKit and
 * Android webviews do not resolve `<use>` into (see .cover-sprite in styles.css).
 */
export function installCoverSprite(): void {
  const box = h("div", { class: "cover-sprite", "aria-hidden": "true" });
  box.innerHTML = COVER_SPRITE;
  document.body.prepend(box);
}

/**
 * One grid card (design 4.2): cover, then format icon, title, author and ⋮. No tags or place line; those are in the
 * book view. The cover is a button that opens the book view through the same card-tap path as a list row (no data-act).
 */
export function renderTile(state: CardState, hit: Hit, inTrash: boolean): HTMLElement {
  const b = hit.book;
  const id = String(b.id);
  const title = setHighlighted(h("h3", { id: `row-title-${id}`, class: "tile-title" }), b.title, hit.ranges.title);
  const author = b.author ? setHighlighted(h("span", { class: "author" }), b.author, hit.ranges.author) : h("span", { class: "author unknown" }, t("author.unknown"));
  const name = h("div", { class: "tile-name" }, formatMark(b), h("div", { class: "tile-text" }, title, author));
  const opens = !inTrash && !state.selecting; // the Trash never opened the book view
  const cover = opens
    ? h("button", { type: "button", class: "tile-cover", "aria-labelledby": `tile-view-${id} row-title-${id}` }, h("span", { class: "sr-only", id: `tile-view-${id}` }, t("dialog.view")), renderCover(b))
    : h("div", { class: "tile-cover" }, renderCover(b));
  const line = snippetLine(hit, rowTags(b.tags, hit.tagRanges, 0)); // no tags on a card, so every matched tag is a hidden match
  const where = placeLine(state, b);

  if (state.selecting) {
    const on = state.selected.has(b.id);
    const box = h("input", { type: "checkbox", class: "sel-box", "aria-label": t("select.item", { title: b.title }) });
    box.checked = on;
    return h("article", { class: `card tile selectable${on ? " selected" : ""}`, "data-id": id }, box, cover, name, line, where);
  }
  name.append(rowMenuEnd(b, inTrash));
  return h("article", { class: "card tile viewable", "data-id": id }, cover, name, line, where);
}

/**
 * A card has no place line, so a `loc:` search says which place matched ("Location: …"), like the other snippets.
 * It shows the list's place line (current language), not the bilingual search text.
 */
function placeLine(state: CardState, b: Book): HTMLElement | null {
  const locs = parseQuery(state.query).locs;
  if (!locs.length) return null;
  const places = state.allCopies
    .filter((c) => c.bookUid === b.uid)
    .map((c) => ({ search: placeSearchText(state.layout, c.bookcaseUid, c.cellUid, c.note) ?? "", display: placeText(state.layout, c.bookcaseUid, c.cellUid, cellLabel) }));
  const sn = placeDisplaySnippet(places, locs);
  if (!sn) return null;
  return h("p", { class: "row-snippet" }, h("span", { class: "row-snippet-label" }, t("place.legend")), setHighlighted(h("span"), sn.text, sn.ranges));
}

// ⋮ menus: one open at a time (src/rowMenu.ts). A view is cached per button so toggling recognises the open one.
type RowMenu = MenuView & { btn: HTMLButtonElement; menu: HTMLElement };
export const rowMenus = createMenuGroup<RowMenu>();
const rowMenuViews = new WeakMap<HTMLButtonElement, RowMenu>();

export function rowMenuView(btn: HTMLButtonElement): RowMenu {
  let view = rowMenuViews.get(btn);
  if (view) return view;
  const menu = $(btn.getAttribute("aria-controls")!);
  const items = () => Array.from(menu.querySelectorAll<HTMLButtonElement>("[role=menuitem]"));
  view = {
    btn,
    menu,
    setOpen(open) {
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      if (!open) return;
      const pos = placeMenu(btn.getBoundingClientRect(), menu.offsetWidth, menu.offsetHeight, window.innerWidth, window.innerHeight);
      menu.style.left = `${pos.left}px`;
      menu.style.top = `${pos.top}px`;
    },
    count: () => items().length,
    focusItem: (i) => items()[i]?.focus({ preventScroll: true }),
    focusButton: () => btn.focus({ preventScroll: true }),
    activate: (i) => items()[i]?.click(),
  };
  rowMenuViews.set(btn, view);
  return view;
}

/** After a menu action redraws the list, focus the same book's ⋮ again (unless something else, like a dialog, took it). */
export function refocusRowMenu(id: number) {
  const el = document.activeElement;
  if (el && el !== document.body) return;
  document.getElementById(`row-more-${id}`)?.focus({ preventScroll: true });
}
