import type { Template } from "./bookcase/types";
import type { Floor } from "./floorplan/types";
export type Format = "" | "physical" | "ebook" | "edoc";

export interface Book {
  id: number;
  /** Random id, stable across devices; what a future sync matches records by. */
  uid: string;
  title: string;
  author: string;
  publisher: string;
  tags: string[];
  description: string;
  format: Format | string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface BookInput {
  title: string;
  author: string;
  publisher: string;
  tags: string[];
  description: string;
  format: Format | string;
}

export interface Settings {
  dataDir: string;
  defaultDataDir: string;
  isDefault: boolean;
  warning: { dir: string; error: string } | null;
  version: string;
  /** Android/iOS build: no folder picker, no in-app updater. */
  mobile: boolean;
  /** Browser/PWA build: records live in this browser's storage. */
  web?: boolean;
}

export interface Relocated {
  settings: Settings;
  reusedExisting: boolean;
}

/** What an import does with a row that matches an existing record (same title + author). */
export type ImportMode = "skip" | "merge" | "overwrite";

/** What the rows of a CSV would do, counted before anything is written. */
export interface ImportPreview {
  new: number;
  existing: number;
  ignored: number;
}

export interface ImportSummary {
  added: number;
  updated: number;
  unchanged: number;
  skipped: number;
}

// ----- "where is it": copies, layouts, full backup ----------------------------------------------

/** One physical copy of a book. Every book always has at least one. */
export interface BookCopy {
  uid: string;
  bookUid: string;
  /** `FloorItem.id` of the bookcase and the cell id inside its type; both set or both null. */
  bookcaseUid: string | null;
  cellUid: string | null;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface CopyInput {
  bookcaseUid: string | null;
  cellUid: string | null;
  note: string;
}

/** Bookcase types and floors, in display order. */
export interface Layout {
  templates: Template[];
  floors: Floor[];
}

/** Merge adds what the file has and the library lacks; replace makes the library exactly the file. */
export type BackupMode = "merge" | "replace";

/** What is in a backup file, counted before anything is written. */
export interface BackupPreview {
  books: number;
  copies: number;
  templates: number;
  floors: number;
  /** Books of the file that the library does not have yet (matched by uid). */
  newBooks: number;
}

export interface BackupSummary {
  booksAdded: number;
  booksSkipped: number;
  copiesAdded: number;
  templatesAdded: number;
  floorsAdded: number;
  /** Copies that lost their place because the layout does not contain it. */
  clearedLocations: number;
  replaced: boolean;
}
