// Cover icons (docs/design.md 5): the genre icon drawn in the middle of a generated cover.
// The genre table (tag aliases, title/author keywords, icon ids) is data in coverGenres.json so it can be tuned
// without touching code. Icons are symbols of assets/cover-icons.svg, used as they are.

import GENRES from "./coverGenres.json";
import { COVER_TONES, fnv1a } from "./cover";
import { isHiddenTag } from "./pin";
import type { Book } from "./types";

export interface CoverGenre {
  name: string;
  icons: string[];
  tags: string[];
  keywords: string[];
}

export const COVER_GENRES: readonly CoverGenre[] = GENRES.genres;
export const DEFAULT_COVER_ICON = "cover-book";

/** Tag form used for matching: lower case, without `#` and without any whitespace (so "#Self Help" = "selfhelp"). */
export const normalizeTag = (tag: string): string => tag.toLowerCase().replace(/[#\s]/g, "");

const byTag = new Map<string, CoverGenre>();
for (const g of COVER_GENRES) for (const a of g.tags) byTag.set(normalizeTag(a), g);

// Latin keywords must match whole words ("art" is not in "start"); Korean ones have no spaces to lean on, so they
// match anywhere and are kept to two or more letters in the data.
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const matchers = COVER_GENRES.map((g) => ({
  genre: g,
  tests: g.keywords.map((k) => (/^[\x00-\x7f]+$/.test(k) ? new RegExp(`\\b${escape(k)}\\b`) : k)),
}));

/** The genre of a book: the first of its visible tags that names one, else the first genre whose keyword is in the title or author. */
export function coverGenre(b: Pick<Book, "title" | "author" | "tags">): CoverGenre | null {
  for (const tag of b.tags) {
    if (isHiddenTag(tag)) continue;
    const g = byTag.get(normalizeTag(tag));
    if (g) return g;
  }
  const text = `${b.title}\n${b.author}`.toLowerCase();
  for (const { genre, tests } of matchers) {
    if (tests.some((k) => (typeof k === "string" ? text.includes(k) : k.test(text)))) return genre;
  }
  return null;
}

/**
 * The icon id of a book's cover. A genre with several icons picks one by the same hash and input as the cover colour
 * (no stored field). The hash is divided by the number of colours first: six is a multiple of two and three, so
 * `hash % n` would tie each icon to fixed colours.
 */
export function coverIcon(b: Pick<Book, "uid" | "title" | "author" | "tags">): string {
  const g = coverGenre(b);
  if (!g) return DEFAULT_COVER_ICON;
  if (g.icons.length === 1) return g.icons[0];
  const h = fnv1a(b.uid || `${b.title}\u0000${b.author}`);
  return g.icons[Math.floor(h / COVER_TONES.length) % g.icons.length];
}
