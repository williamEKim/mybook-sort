// Search engine for mybooksort. Pure functions, no DOM: unit-tested with vitest.
//
// Query language (all optional, plain words just work):
//   dune herbert        every word must match somewhere (title, author, tags, publisher, description)
//   "exact phrase"      phrase must appear as written
//   -word               exclude records containing word
//   author:kim          restrict a word to one field (title, author, publisher/pub, desc, tag, fmt)
//   #philosophy         tag that starts with the text (same as tag:philosophy)
//   fmt:ebook           format filter (physical, ebook, edoc)
// Matching ignores case and accents. Typos are tolerated for longer words. Korean initial
// consonants (초성) work, e.g. "ㅎㄱ" finds "한강". Korean operator names (저자: 제목: 태그: ...)
// are accepted too.

import type { Book } from "./types";

export type Range = [start: number, end: number];
export type TextField = "title" | "author" | "publisher" | "description";
export type MatchField = TextField | "tags";

export interface Hit {
  book: Book;
  score: number;
  /** Highlight ranges (UTF-16 indices into the original string) per text field. */
  ranges: Partial<Record<TextField, Range[]>>;
  /** Highlight ranges per tag, keyed by index in `book.tags`. */
  tagRanges: Record<number, Range[]>;
  /** Fields in which at least one term matched, in display order. */
  matched: MatchField[];
}

const FIELD_WEIGHT: Record<MatchField, number> = {
  title: 5,
  author: 3,
  tags: 3,
  publisher: 1.5,
  description: 1,
};
const FIELD_ORDER: MatchField[] = ["title", "author", "tags", "publisher", "description"];
/** Fields where typo-tolerant matching is allowed (description is too noisy). */
const FUZZY_FIELDS = new Set<MatchField>(["title", "author", "tags", "publisher"]);

// ---------------------------------------------------------------------------------------------
// Normalisation with index mapping (so highlights point at the original text)
// ---------------------------------------------------------------------------------------------

interface Norm {
  norm: string;
  /** For each UTF-16 unit of `norm`, start/end index in the original string. */
  starts: number[];
  ends: number[];
  cho?: string;
  /** `norm` without whitespace, and for each of its units the index in `norm` (spacing-insensitive matching). */
  compact?: string;
  cmap?: number[];
}

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
const WORD_CHAR = /[\p{L}\p{N}]/u;
const COMBINING = /[̀-ͯ]/g;
const CHO_ONLY = /^[ㄱ-ㅎ]+$/;
const CHO_LIST = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";

export function normalize(text: string): Norm {
  let norm = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let pos = 0;
  for (const ch of text) {
    const s = pos;
    const e = pos + ch.length;
    pos = e;
    const out = HANGUL.test(ch) ? ch : ch.normalize("NFD").replace(COMBINING, "").toLowerCase();
    for (let k = 0; k < out.length; k++) {
      starts.push(s);
      ends.push(e);
    }
    norm += out;
  }
  return { norm, starts, ends };
}

function choseong(n: Norm): string {
  if (n.cho !== undefined) return n.cho;
  let out = "";
  for (let i = 0; i < n.norm.length; i++) {
    const c = n.norm.charCodeAt(i);
    out += c >= 0xac00 && c <= 0xd7a3 ? CHO_LIST[Math.floor((c - 0xac00) / 588)] : n.norm[i];
  }
  n.cho = out;
  return out;
}

/** Optimal-string-alignment distance (Levenshtein plus adjacent transpositions). */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (!al) return bl;
  if (!bl) return al;
  let prev2: number[] = [];
  let prev: number[] = Array.from({ length: bl + 1 }, (_, j) => j);
  for (let i = 1; i <= al; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[bl];
}

// ---------------------------------------------------------------------------------------------
// Matching one normalised query term against one normalised text
// ---------------------------------------------------------------------------------------------

interface FieldMatch {
  score: number;
  ranges: Range[];
}

type Mode = "any" | "prefix" | "exact";

function matchNorm(n: Norm, q: string, mode: Mode, fuzzy: boolean): FieldMatch | null {
  if (!q) return null;
  const ranges: Range[] = [];
  let best = 0;
  let from = 0;
  while (ranges.length < 20) {
    const a = n.norm.indexOf(q, from);
    if (a < 0) break;
    from = a + q.length;
    if (mode === "prefix" && a !== 0) break;
    const b = a + q.length;
    const whole = a === 0 && b === n.norm.length;
    const wordStart = a === 0 || !WORD_CHAR.test(n.norm[a - 1]);
    best = Math.max(best, whole ? 1.5 : wordStart ? 1 : 0.7);
    ranges.push([n.starts[a], n.ends[b - 1]]);
    if (mode === "prefix") break;
  }
  if (ranges.length) return { score: best, ranges };
  if (mode !== "any") return null;

  // Spacing mistakes: "해리포터" finds "해리 포터" and the other way round.
  const cq = q.replace(/\s+/g, "");
  if (cq.length >= 2) {
    if (n.compact === undefined) {
      n.compact = "";
      n.cmap = [];
      for (let i = 0; i < n.norm.length; i++) {
        if (/\s/.test(n.norm[i])) continue;
        n.compact += n.norm[i];
        n.cmap.push(i);
      }
    }
    const a = n.compact.indexOf(cq);
    if (a >= 0 && !CHO_ONLY.test(cq)) {
      const from = n.cmap![a];
      const to = n.cmap![a + cq.length - 1];
      return { score: 0.55, ranges: [[n.starts[from], n.ends[to]]] };
    }
  }

  if (CHO_ONLY.test(q)) {
    const cho = choseong(n);
    let a = cho.indexOf(q);
    while (a >= 0 && ranges.length < 20) {
      ranges.push([n.starts[a], n.ends[a + q.length - 1]]);
      a = cho.indexOf(q, a + q.length);
    }
    return ranges.length ? { score: 0.6, ranges } : null;
  }

  if (!fuzzy) return null;
  const minLen = HANGUL.test(q) ? 3 : 4;
  if (q.length < minLen) return null;
  const maxDist = q.length >= 8 ? 2 : 1;
  const wordRe = /[\p{L}\p{N}]+/gu;
  let m: RegExpExecArray | null;
  let bestDist = Infinity;
  while ((m = wordRe.exec(n.norm)) && ranges.length < 20) {
    const w = m[0];
    if (Math.abs(w.length - q.length) > maxDist && w.length < q.length) continue;
    let d = editDistance(w, q);
    // Allow a typo in the part the user has typed so far: compare with the word's prefix.
    if (w.length > q.length) d = Math.min(d, editDistance(w.slice(0, q.length), q));
    if (d <= maxDist) {
      bestDist = Math.min(bestDist, d);
      ranges.push([n.starts[m.index], n.ends[m.index + w.length - 1]]);
    }
  }
  return ranges.length ? { score: 0.45 - 0.1 * bestDist, ranges } : null;
}

// ---------------------------------------------------------------------------------------------
// Query parsing
// ---------------------------------------------------------------------------------------------

type FieldFilter = MatchField | "any";

interface Term {
  q: string;
  field: FieldFilter;
  mode: Mode;
  fuzzy: boolean;
}

export interface ParsedQuery {
  terms: Term[];
  excluded: Term[];
  formats: string[];
  /** `loc:` words: every one must start a word of some place of the book (floor, bookcase, tier/cell, note). */
  locs: string[];
  locsExcluded: string[];
  /** `loc:none` (only books without a place) / `-loc:none` (only books with a place). */
  unplaced: boolean;
  placedOnly: boolean;
}

const OPERATORS: Record<string, MatchField | "format" | "loc"> = {
  title: "title", 제목: "title",
  author: "author", 저자: "author", by: "author",
  publisher: "publisher", pub: "publisher", 출판사: "publisher",
  desc: "description", description: "description", 설명: "description",
  tag: "tags", tags: "tags", 태그: "tags",
  fmt: "format", format: "format", 형식: "format",
  loc: "loc", place: "loc", 위치: "loc",
};

const NO_PLACE = new Set(["none", "unplaced", "없음", "미지정"]);
const flat = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** True when `q` occurs in `text` starting at a word start. Both are already normalized and flattened. */
function hasWordStart(text: string, q: string): boolean {
  for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + 1)) {
    if (i === 0 || text[i - 1] === " ") return true;
  }
  return false;
}

/** Same spellings as the Rust side (`normalize_format`). */
export function normalizeFormat(raw: string): string {
  const s = raw.trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (["physical", "physicalbook", "book", "paper", "print", "종이책", "실물"].includes(s)) return "physical";
  if (["ebook", "epub", "전자책"].includes(s)) return "ebook";
  if (["edoc", "doc", "document", "pdf", "전자문서", "문서"].includes(s)) return "edoc";
  return "";
}

const TOKEN = /(-)?(?:([\p{L}]+):)?(?:"([^"]*)"|(\S+))/gu;

export function parseQuery(input: string): ParsedQuery {
  const parsed: ParsedQuery = { terms: [], excluded: [], formats: [], locs: [], locsExcluded: [], unplaced: false, placedOnly: false };
  const src = input.normalize("NFC");
  let m: RegExpExecArray | null;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(src))) {
    const negated = !!m[1];
    const opName: string | undefined = m[2]?.toLowerCase();
    const op = opName ? OPERATORS[opName] : undefined;
    let body = m[3] !== undefined ? m[3] : m[4] ?? "";
    const quoted = m[3] !== undefined;
    if (opName && !op) {
      // Not a known operator ("c++:", "re:zero"): treat the whole token as plain text.
      body = `${m[2]}:${body}`;
    }
    let field: FieldFilter = "any";
    let mode: Mode = "any";
    if (!quoted && body.startsWith("#") && !op) {
      field = "tags";
      mode = "prefix";
      body = body.replace(/^#+/, "");
    } else if (op === "format") {
      const f = normalizeFormat(body);
      if (f && !negated) parsed.formats.push(f);
      continue;
    } else if (op === "loc") {
      const q = flat(normalize(body.replace(/^"+|"+$/g, "")).norm);
      if (!q) continue;
      if (NO_PLACE.has(q)) {
        if (negated) parsed.placedOnly = true;
        else parsed.unplaced = true;
      } else (negated ? parsed.locsExcluded : parsed.locs).push(q);
      continue;
    } else if (op) {
      field = op;
      if (op === "tags") mode = "prefix";
    }
    body = body.replace(/^"+|"+$/g, "").trim();
    const q = normalize(body).norm;
    if (!q) continue;
    const term: Term = { q, field, mode, fuzzy: !quoted && !negated && mode === "any" };
    (negated ? parsed.excluded : parsed.terms).push(term);
  }
  return parsed;
}

// ---------------------------------------------------------------------------------------------
// Searching
// ---------------------------------------------------------------------------------------------

interface Prepared {
  title: Norm;
  author: Norm;
  publisher: Norm;
  description: Norm;
  tags: Norm[];
}

const cache = new WeakMap<Book, Prepared>();

function prepare(b: Book): Prepared {
  let p = cache.get(b);
  if (!p) {
    p = {
      title: normalize(b.title),
      author: normalize(b.author),
      publisher: normalize(b.publisher),
      description: normalize(b.description),
      tags: b.tags.map(normalize),
    };
    cache.set(b, p);
  }
  return p;
}

function addRanges(target: Range[], add: Range[]) {
  for (const r of add) if (!target.some((t) => t[0] === r[0] && t[1] === r[1])) target.push(r);
}

/** Returns hits sorted by relevance. An empty query returns every book in its original order. */
export function search(books: Book[], query: string, opts: { format?: string; places?: (book: Book) => string[] } = {}): Hit[] {
  const pq = parseQuery(query);
  const hits: Hit[] = [];

  outer: for (const book of books) {
    // `fmt:` operators are alternatives (fmt:ebook fmt:edoc = either); the UI filter narrows further.
    if (pq.formats.length && !pq.formats.includes(book.format)) continue;
    if (opts.format && book.format !== opts.format) continue;
    if (pq.locs.length || pq.locsExcluded.length || pq.unplaced || pq.placedOnly) {
      const ps = (opts.places?.(book) ?? []).map((x) => flat(normalize(x).norm));
      if ((pq.unplaced && ps.length) || (pq.placedOnly && !ps.length)) continue;
      if (!pq.locs.every((q) => ps.some((p) => hasWordStart(p, q)))) continue;
      if (pq.locsExcluded.some((q) => ps.some((p) => hasWordStart(p, q)))) continue;
    }
    const hit: Hit = { book, score: 0, ranges: {}, tagRanges: {}, matched: [] };
    if (!pq.terms.length && !pq.excluded.length) {
      hits.push(hit);
      continue;
    }
    const p = prepare(book);

    for (const ex of pq.excluded) {
      for (const f of FIELD_ORDER) {
        if (ex.field !== "any" && ex.field !== f) continue;
        const texts = f === "tags" ? p.tags : [p[f]];
        if (texts.some((t) => matchNorm(t, ex.q, "any", false))) continue outer;
      }
    }

    const matched = new Set<MatchField>();
    for (const term of pq.terms) {
      let termScore = 0;
      let fieldsHit = 0;
      for (const f of FIELD_ORDER) {
        if (term.field !== "any" && term.field !== f) continue;
        const fuzzy = term.fuzzy && FUZZY_FIELDS.has(f);
        let fieldBest = 0;
        if (f === "tags") {
          p.tags.forEach((t, i) => {
            const m = matchNorm(t, term.q, term.mode, fuzzy);
            if (!m) return;
            fieldBest = Math.max(fieldBest, m.score);
            const arr = (hit.tagRanges[i] ??= []);
            addRanges(arr, m.ranges);
          });
        } else {
          const m = matchNorm(p[f], term.q, term.mode, fuzzy);
          if (m) {
            fieldBest = m.score;
            addRanges((hit.ranges[f] ??= []), m.ranges);
          }
        }
        if (fieldBest > 0) {
          matched.add(f);
          fieldsHit++;
          termScore = Math.max(termScore, fieldBest * FIELD_WEIGHT[f]);
        }
      }
      if (!fieldsHit) continue outer; // every term must match somewhere
      hit.score += termScore + 0.2 * (fieldsHit - 1);
    }
    for (const arr of Object.values(hit.ranges)) arr.sort((a, b) => a[0] - b[0]);
    for (const arr of Object.values(hit.tagRanges)) arr.sort((a, b) => a[0] - b[0]);
    hit.matched = FIELD_ORDER.filter((f) => matched.has(f));
    hits.push(hit);
  }

  if (pq.terms.length) {
    // Stable sort: ties keep the incoming order (most recently edited first).
    hits.sort((a, b) => b.score - a.score);
  }
  return hits;
}

/**
 * Shortens a long text to a window around the first highlight so matches in the description are
 * visible. Returned ranges are relative to the returned text.
 */
export function snippet(text: string, ranges: Range[] = [], max = 180): { text: string; ranges: Range[] } {
  if (text.length <= max) return { text, ranges };
  const firstStart = ranges.length ? ranges[0][0] : 0;
  let start = Math.max(0, firstStart - 50);
  let end = Math.min(text.length, start + max);
  start = Math.max(0, Math.min(start, end - max));
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  const out = prefix + text.slice(start, end).trim() + suffix;
  const lead = text.slice(start, end).length - text.slice(start, end).trimStart().length;
  const shift = prefix.length - start - lead;
  const shifted: Range[] = [];
  for (const [s, e] of ranges) {
    if (e <= start + lead || s >= end) continue;
    shifted.push([Math.max(s, start + lead) + shift, Math.min(e, end) + shift]);
  }
  return { text: out, ranges: shifted };
}

/**
 * For a `loc:` search, the first place of a book that a `loc:` word matched, with highlight ranges in that place text.
 * `locs` are `parseQuery(...).locs` (normalized, flattened). Null when there are none or no place matches, so a search
 * without a place operator shows nothing extra. The match rule is the one `search` filters with (word start).
 */
export function placeSnippet(places: readonly string[], locs: readonly string[]): { text: string; ranges: Range[] } | null {
  if (!locs.length) return null;
  for (const place of places) {
    const n = normalize(place);
    // flatten like `flat`, remembering for each kept unit its index in `n.norm`
    let text = "";
    const at: number[] = [];
    for (let i = 0; i < n.norm.length; i++) {
      if (/[\p{L}\p{N}]/u.test(n.norm[i])) {
        text += n.norm[i];
        at.push(i);
      } else if (text && text[text.length - 1] !== " ") {
        text += " ";
        at.push(i);
      }
    }
    const ranges: Range[] = [];
    for (const q of locs) {
      for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + 1)) {
        if (i === 0 || text[i - 1] === " ") addRanges(ranges, [[n.starts[at[i]], n.ends[at[i + q.length - 1]]]]);
      }
    }
    if (ranges.length) return { text: place, ranges: ranges.sort((a, b) => a[0] - b[0]) };
  }
  return null;
}

/**
 * The place a card shows for a `loc:` search: the first copy whose search text (both languages, see placeSearchText)
 * matched, written as the list's place line in the current language. Only matches inside that display text are
 * highlighted; a match only in the hidden other-language alias shows the display text plain. Copies with no place in
 * the layout have nothing to show and are skipped.
 */
export function placeDisplaySnippet(
  places: readonly { search: string; display: string | null }[],
  locs: readonly string[],
): { text: string; ranges: Range[] } | null {
  if (!locs.length) return null;
  for (const p of places) {
    if (!p.display || !placeSnippet([p.search], locs)) continue;
    return { text: p.display, ranges: placeSnippet([p.display], locs)?.ranges ?? [] };
  }
  return null;
}
