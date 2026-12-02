// Record rules shared by every storage backend that is not the Rust core (the browser/PWA build).
// This is a port of `mybooksort-core`: tag/format normalisation, validation, CSV export/import and
// the ordering of lists. tests/library.test.ts runs both implementations against the same fixtures
// in tests/fixtures/, which is what keeps CSV files interchangeable between platforms.

import { parseCsv, toCsv } from "./csv";
import type { Book, BookInput, ImportMode } from "./types";

const NOT_ALNUM = /[^\p{L}\p{N}]/gu;

/** Strip `#`, trim, replace inner whitespace with `-`, drop empties, dedupe case-insensitively. */
export function normalizeTags(tags: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of tags) {
    let t = raw.trim().replace(/^#+/, "").trim();
    if (!t) continue;
    t = t.split(/\s+/).join("-");
    if (!out.some((e) => e.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out;
}

/** Loose spellings in, one of "", "physical", "ebook", "edoc" out. */
export function canonicalFormat(raw: string): string {
  const s = raw.trim().toLowerCase().replace(NOT_ALNUM, "");
  switch (s) {
    case "physical": case "physicalbook": case "book": case "paper": case "print": case "종이책": case "실물":
      return "physical";
    case "ebook": case "epub": case "전자책":
      return "ebook";
    case "edoc": case "doc": case "document": case "pdf": case "전자문서": case "문서":
      return "edoc";
    default:
      return "";
  }
}

/** Trims, validates and normalises user input (throws if the title is missing). A blank author or "N/A" means "unknown author". */
export function cleanInput(input: BookInput): BookInput {
  const title = input.title.trim();
  const author = /^n\/a$/i.test(input.author.trim()) ? "" : input.author.trim();
  if (!title) throw new Error("title is required");
  return {
    title,
    author,
    publisher: input.publisher.trim(),
    tags: normalizeTags(input.tags),
    description: input.description.trim(),
    format: canonicalFormat(input.format),
  };
}

/** Random 128-bit id as 32 hex characters. */
export function newUid(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export const dedupeKey = (title: string, author: string) => `${title.trim().toLowerCase()}\u001f${author.trim().toLowerCase()}`;

/** Live records: newest edit first. */
export const sortLive = (books: Book[]): Book[] => [...books].sort((a, b) => b.updatedAt - a.updatedAt || b.id - a.id);
/** Trash: most recently deleted first. */
export const sortTrash = (books: Book[]): Book[] => [...books].sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0) || b.id - a.id);

// ----- CSV ---------------------------------------------------------------------------------------

const FORMULA_START = /^[=+\-@\t\r]/;

/** Neutralise spreadsheet formula injection when a cell starts with a formula trigger. */
export const csvSafe = (s: string): string => (FORMULA_START.test(s) ? `'${s}` : s);
/** Inverse of {@link csvSafe}. */
export const csvUnsafe = (s: string): string => (s.startsWith("'") && FORMULA_START.test(s.slice(1)) ? s.slice(1) : s);

/** CSV (UTF-8 with BOM so Excel shows Korean correctly) of the given live records, in the given order. */
export function exportCsvText(live: Book[]): string {
  const rows = [["title", "author", "publisher", "tags", "description", "format"]];
  for (const b of live) {
    rows.push([
      csvSafe(b.title),
      csvSafe(b.author),
      csvSafe(b.publisher),
      csvSafe(b.tags.map((t) => `#${t}`).join(" ")),
      csvSafe(b.description),
      b.format,
    ]);
  }
  return "﻿" + toCsv(rows);
}

export interface ImportPlan {
  adds: BookInput[];
  /** Existing records (by id) and what they become; only records that actually change. */
  updates: { id: number; input: BookInput }[];
  /** Rows that matched an existing record and (merge/overwrite) changed nothing. */
  unchanged: number;
  /** Rows that matched an existing record, whatever the mode did with them. */
  matched: number;
  /** Rows ignored in every mode: no title/author, or a repeat of an earlier row. */
  ignored: number;
}

const toInput = (b: Book): BookInput => ({
  title: b.title,
  author: b.author,
  publisher: b.publisher,
  tags: [...b.tags],
  description: b.description,
  format: b.format,
});

const sameInput = (a: BookInput, b: BookInput) =>
  a.title === b.title &&
  a.author === b.author &&
  a.publisher === b.publisher &&
  a.description === b.description &&
  a.format === b.format &&
  a.tags.length === b.tags.length &&
  a.tags.every((t, i) => t === b.tags[i]);

/**
 * The record an existing book becomes when CSV row `row` (already cleaned) is imported in merge or
 * overwrite mode. Title and author identify the record and are never changed.
 *  - merge: tags are added to the existing ones; publisher, description and format are filled
 *    only where the existing record has none.
 *  - overwrite: non-empty CSV values replace the existing ones (tags are replaced, not added);
 *    empty cells never erase anything.
 */
export function mergeInput(book: Book, row: BookInput, mode: ImportMode): BookInput {
  const out = toInput(book);
  if (mode === "overwrite") {
    if (row.publisher) out.publisher = row.publisher;
    if (row.description) out.description = row.description;
    if (row.format) out.format = row.format;
    if (row.tags.length) out.tags = [...row.tags];
  } else if (mode === "merge") {
    if (!out.publisher) out.publisher = row.publisher;
    if (!out.description) out.description = row.description;
    if (!out.format) out.format = row.format;
    out.tags = normalizeTags([...out.tags, ...row.tags]);
  }
  return out;
}

/**
 * Decides what an import does. Rows without title/author and repeats of an earlier row are always
 * ignored; `mode` says what happens to rows that match an existing live record (same title +
 * author, case-insensitive). Throws if the header lacks title and author columns.
 */
export function planImport(text: string, existingLive: Book[], mode: ImportMode): ImportPlan {
  const rows = parseCsv(text.replace(/^\ufeff+/, ""));
  const headers = (rows[0] ?? []).map((h) => h.trim().toLowerCase().replace(NOT_ALNUM, ""));
  const find = (names: string[]) => {
    const i = headers.findIndex((h) => names.includes(h));
    return i < 0 ? undefined : i;
  };
  const ciTitle = find(["title", "제목"]);
  const ciAuthor = find(["author", "저자"]);
  if (ciTitle === undefined || ciAuthor === undefined) throw new Error("CSV needs at least 'title' and 'author' columns");
  const ciPub = find(["publisher", "출판사"]);
  const ciTags = find(["tags", "tag", "hashtag", "hashtags", "태그"]);
  const ciDesc = find(["description", "shortdescription", "설명"]);
  const ciFmt = find(["format", "형식"]);

  const existing = new Map(existingLive.map((b) => [dedupeKey(b.title, b.author), b]));
  const seen = new Set<string>();
  const plan: ImportPlan = { adds: [], updates: [], unchanged: 0, matched: 0, ignored: 0 };
  for (const rec of rows.slice(1)) {
    const cell = (i: number | undefined) => (i === undefined || rec[i] === undefined ? "" : csvUnsafe(rec[i]));
    const raw: BookInput = {
      title: cell(ciTitle),
      author: cell(ciAuthor),
      publisher: cell(ciPub),
      tags: cell(ciTags).split(/[\s,]+/),
      description: cell(ciDesc),
      format: cell(ciFmt),
    };
    if (!raw.title.trim()) {
      plan.ignored++;
      continue;
    }
    const input = cleanInput(raw);
    const key = dedupeKey(input.title, input.author);
    if (seen.has(key)) {
      plan.ignored++;
      continue;
    }
    seen.add(key);
    const book = existing.get(key);
    if (!book) {
      plan.adds.push(input);
      continue;
    }
    plan.matched++;
    if (mode === "skip") continue;
    const merged = mergeInput(book, input, mode);
    if (sameInput(merged, toInput(book))) plan.unchanged++;
    else plan.updates.push({ id: book.id, input: merged });
  }
  return plan;
}
