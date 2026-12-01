// Full backup file (JSON): books (also trashed ones), their copies and places, the bookcase layouts
// and the librarian-mode switch. This is the TypeScript twin of core/src/backup.rs; both read and write
// the same file, and tests/fixtures/backup-v1.json is run through both. Records refer to each other
// by uid, never by the numeric ids of one database.

import { parseFloor } from "./floorplan/geometry";
import { parseTemplate } from "./bookcase/model";
import { cleanInput, newUid } from "./library";
import type { BackupMode, BackupPreview, BackupSummary, Book, BookCopy, CopyInput, Layout } from "./types";

export const BACKUP_FORMAT = "mybooksort-backup";
export const BACKUP_VERSION = 1;
const MAX_NOTE = 500;
const MAX_ID = 100;

export type BackupBook = Omit<Book, "id">;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: number;
  books: BackupBook[];
  copies: BookCopy[];
  templates: Layout["templates"];
  floors: Layout["floors"];
  settings: { librarianMode: boolean };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const goodUid = (v: unknown): v is string => typeof v === "string" && v.length > 0 && [...v].length <= MAX_ID;
const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const int = (v: unknown, what: string): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`backup: ${what} must be a number`);
  return Math.trunc(v);
};

/** Parses and checks backup text. Books are normalised like any other input. Throws on anything wrong. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ""));
  } catch (e) {
    throw new Error(`not a mybooksort backup: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!isObj(raw) || raw.format !== BACKUP_FORMAT) throw new Error("not a mybooksort backup");
  const version = raw.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) throw new Error("not a mybooksort backup");
  if (version > BACKUP_VERSION) throw new Error(`this backup is version ${version}, this version of mybooksort reads up to ${BACKUP_VERSION}`);
  if (!Array.isArray(raw.books)) throw new Error("backup has no books list");

  const bookUids = new Set<string>();
  const books: BackupBook[] = raw.books.map((rb: unknown) => {
    if (!isObj(rb)) throw new Error("backup has a book that is not an object");
    if (!goodUid(rb.uid) || bookUids.has(rb.uid)) throw new Error("backup has a book without a usable id, or a repeated one");
    bookUids.add(rb.uid);
    const tags = Array.isArray(rb.tags) ? rb.tags.filter((t): t is string => typeof t === "string") : [];
    const c = cleanInput({ title: str(rb.title), author: str(rb.author), publisher: str(rb.publisher), tags, description: str(rb.description), format: str(rb.format) });
    const deleted = rb.deletedAt === undefined || rb.deletedAt === null ? null : int(rb.deletedAt, "deletedAt");
    return { ...c, uid: rb.uid, createdAt: int(rb.createdAt, "createdAt"), updatedAt: int(rb.updatedAt, "updatedAt"), deletedAt: deleted };
  });

  const copyUids = new Set<string>();
  const copies: BookCopy[] = (Array.isArray(raw.copies) ? raw.copies : []).map((rc: unknown) => {
    if (!isObj(rc)) throw new Error("backup has a copy that is not an object");
    if (!goodUid(rc.uid) || copyUids.has(rc.uid)) throw new Error("backup has a copy without a usable id, or a repeated one");
    copyUids.add(rc.uid);
    if (!goodUid(rc.bookUid) || !bookUids.has(rc.bookUid)) throw new Error("backup has a copy of a book that is not in the file");
    const hasCase = rc.bookcaseUid !== undefined && rc.bookcaseUid !== null;
    const hasCell = rc.cellUid !== undefined && rc.cellUid !== null;
    if (hasCase !== hasCell) throw new Error("backup has a copy with half a place");
    if (hasCase && (!goodUid(rc.bookcaseUid) || !goodUid(rc.cellUid))) throw new Error("backup has a copy with an unusable place");
    return {
      uid: rc.uid,
      bookUid: rc.bookUid,
      bookcaseUid: hasCase ? (rc.bookcaseUid as string) : null,
      cellUid: hasCell ? (rc.cellUid as string) : null,
      note: str(rc.note).trim().slice(0, MAX_NOTE),
      createdAt: int(rc.createdAt, "createdAt"),
      updatedAt: int(rc.updatedAt, "updatedAt"),
    };
  });

  const asList = (v: unknown, what: string): unknown[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) throw new Error(`backup: ${what} must be a list`);
    return v;
  };
  const templates = asList(raw.templates, "templates").map(parseTemplate);
  const floors = asList(raw.floors, "floors").map(parseFloor);
  for (const [kind, docs] of [["template", templates], ["floor", floors]] as const) {
    const ids = new Set(docs.map((d) => d.id));
    if (ids.size !== docs.length) throw new Error(`backup has a repeated ${kind} id`);
  }
  const settings = isObj(raw.settings) ? raw.settings : {};
  return {
    format: BACKUP_FORMAT,
    version,
    exportedAt: typeof raw.exportedAt === "number" ? raw.exportedAt : 0,
    books,
    copies,
    templates,
    floors,
    settings: { librarianMode: settings.librarianMode === true },
  };
}

const byCreated = (a: BookCopy, b: BookCopy) => a.createdAt - b.createdAt || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0);

/** Builds the file for a library: books by id, copies oldest first. */
export function buildBackup(books: readonly Book[], copies: readonly BookCopy[], layout: Layout, librarianMode: boolean, now: number): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now,
    books: [...books].sort((a, b) => a.id - b.id).map(({ id: _id, ...rest }) => rest),
    copies: [...copies].sort(byCreated).map((c) => ({ ...c })),
    templates: layout.templates,
    floors: layout.floors,
    settings: { librarianMode },
  };
}

export const backupText = (file: BackupFile): string => JSON.stringify(file, null, 2) + "\n";

// ----- places -------------------------------------------------------------------------------------

/** Bookcase uid -> the cell uids it has. Only bookcases whose type exists are listed. */
export function validPlaces(layout: Layout): Map<string, Set<string>> {
  const cellsOf = new Map(layout.templates.map((t) => [t.id, new Set(t.tiers.flatMap((tier) => tier.cells.map((c) => c.id)))]));
  const out = new Map<string, Set<string>>();
  for (const f of layout.floors) {
    for (const item of f.items) {
      const cells = item.templateId ? cellsOf.get(item.templateId) : undefined;
      if (cells) out.set(item.id, cells);
    }
  }
  return out;
}

export const isValidPlace = (layout: Layout, bookcaseUid: string, cellUid: string): boolean => validPlaces(layout).get(bookcaseUid)?.has(cellUid) === true;

/** Checks the place of an edit against the layout; returns the normalised input (note trimmed). Throws if it does not exist. */
export function checkCopyInput(layout: Layout, input: CopyInput): CopyInput {
  const note = input.note.trim().slice(0, MAX_NOTE);
  const { bookcaseUid, cellUid } = input;
  if (bookcaseUid === null && cellUid === null) return { bookcaseUid: null, cellUid: null, note };
  if (!bookcaseUid || !cellUid) throw new Error("a place needs both a bookcase and a cell");
  if (!isValidPlace(layout, bookcaseUid, cellUid)) throw new Error("that place does not exist in the layout");
  return { bookcaseUid, cellUid, note };
}

/** Copies whose place the layout does not have, as copies with the place cleared (updatedAt = now). */
export function clearedCopies(copies: readonly BookCopy[], layout: Layout, now: number): BookCopy[] {
  const valid = validPlaces(layout);
  return copies
    .filter((c) => c.bookcaseUid !== null && !(valid.get(c.bookcaseUid)?.has(c.cellUid ?? "") ?? false))
    .map((c) => ({ ...c, bookcaseUid: null, cellUid: null, updatedAt: now }));
}

/** Layout checks shared by every backend (counts, ids). The editors already guarantee the shapes. */
export function checkLayout(layout: Layout): void {
  if (layout.templates.length > 200 || layout.floors.length > 100) throw new Error("too many bookcase types or floors");
  for (const [kind, docs] of [["template", layout.templates], ["floor", layout.floors]] as const) {
    if (new Set(docs.map((d) => d.id)).size !== docs.length) throw new Error(`repeated ${kind} id`);
  }
}

// ----- import -------------------------------------------------------------------------------------

export interface LibraryState {
  bookUids: ReadonlySet<string>;
  copies: readonly BookCopy[];
  layout: Layout;
}

export interface BackupPlan {
  replace: boolean;
  booksToAdd: BackupBook[];
  /** New copies: from the file plus one for every added book that has none, places already cleared where the layout lacks them. */
  copiesToAdd: BookCopy[];
  /** Copies already in the library that lose their place. */
  copiesToUpdate: BookCopy[];
  layout: Layout;
  /** Replace only. */
  librarianMode: boolean | null;
  summary: BackupSummary;
}

export function previewBackup(file: BackupFile, bookUids: ReadonlySet<string>): BackupPreview {
  return {
    books: file.books.length,
    copies: file.copies.length,
    templates: file.templates.length,
    floors: file.floors.length,
    newBooks: file.books.filter((b) => !bookUids.has(b.uid)).length,
  };
}

/** Decides what importing `file` into `state` does. Pure: the storage layer then writes the plan. */
export function planBackup(file: BackupFile, state: LibraryState, mode: BackupMode, now: number): BackupPlan {
  const replace = mode === "replace";
  const base: LibraryState = replace ? { bookUids: new Set(), copies: [], layout: { templates: [], floors: [] } } : state;
  const booksToAdd = file.books.filter((b) => !base.bookUids.has(b.uid));
  const haveCopy = new Set(base.copies.map((c) => c.uid));
  const copiesToAdd: BookCopy[] = file.copies.filter((c) => !haveCopy.has(c.uid)).map((c) => ({ ...c }));
  const hasCopy = new Set([...base.copies, ...copiesToAdd].map((c) => c.bookUid));
  for (const b of booksToAdd) {
    if (!hasCopy.has(b.uid)) copiesToAdd.push({ uid: newUid(), bookUid: b.uid, bookcaseUid: null, cellUid: null, note: "", createdAt: b.createdAt, updatedAt: b.updatedAt });
  }
  const haveT = new Set(base.layout.templates.map((t) => t.id));
  const haveF = new Set(base.layout.floors.map((f) => f.id));
  const newT = file.templates.filter((t) => !haveT.has(t.id));
  const newF = file.floors.filter((f) => !haveF.has(f.id));
  const layout: Layout = { templates: [...base.layout.templates, ...newT], floors: [...base.layout.floors, ...newF] };
  checkLayout(layout);

  const clearedNew = new Set(clearedCopies(copiesToAdd, layout, now).map((c) => c.uid));
  const finalAdd = copiesToAdd.map((c) => (clearedNew.has(c.uid) ? { ...c, bookcaseUid: null, cellUid: null, updatedAt: now } : c));
  const copiesToUpdate = clearedCopies(base.copies, layout, now);
  return {
    replace,
    booksToAdd,
    copiesToAdd: finalAdd,
    copiesToUpdate,
    layout,
    librarianMode: replace ? file.settings.librarianMode : null,
    summary: {
      booksAdded: booksToAdd.length,
      booksSkipped: file.books.length - booksToAdd.length,
      copiesAdded: finalAdd.length - booksToAdd.filter((b) => !file.copies.some((c) => c.bookUid === b.uid)).length,
      templatesAdded: newT.length,
      floorsAdded: newF.length,
      clearedLocations: clearedNew.size + copiesToUpdate.length,
      replaced: replace,
    },
  };
}
