// Record rules shared by every storage backend that is not the Rust core (the browser/PWA build).
// This is a port of `mybooksort-core`: tag/format normalisation, validation, CSV export/import and
// the ordering of lists. tests/library.test.ts runs both implementations against the same fixtures
// in tests/fixtures/, which is what keeps CSV files interchangeable between platforms.

import { parseCsv, toCsv } from "./csv";
import type { Book, BookInput } from "./types";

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

/** Trims, validates and normalises user input (throws if title or author is missing). */
export function cleanInput(input: BookInput): BookInput {
  const title = input.title.trim();
  const author = input.author.trim();
  if (!title) throw new Error("title is required");
  if (!author) throw new Error("author is required");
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

/**
 * Decides what an import adds. Rows without title/author and rows that duplicate an existing live
 * record (same title + author, case-insensitive) or an earlier row are skipped. Throws if the
 * header lacks title and author columns.
 */
export function planImport(text: string, existingLive: Book[]): { inputs: BookInput[]; skipped: number } {
  const rows = parseCsv(text.replace(/^﻿+/, ""));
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

  const seen = new Set(existingLive.map((b) => dedupeKey(b.title, b.author)));
  const inputs: BookInput[] = [];
  let skipped = 0;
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
    if (!raw.title.trim() || !raw.author.trim() || seen.has(dedupeKey(raw.title, raw.author))) {
      skipped++;
      continue;
    }
    seen.add(dedupeKey(raw.title, raw.author));
    inputs.push(cleanInput(raw));
  }
  return { inputs, skipped };
}
