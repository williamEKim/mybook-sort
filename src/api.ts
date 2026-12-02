// Thin wrapper over the Rust commands. When the page runs in a normal browser (npm run dev,
// without Tauri) an in-memory/localStorage mock with sample books is used so the UI can still be developed.
// Production browser builds (the PWA) use IndexedDB instead; in dev, add ?idb=1 to try it.

import type { BackupMode, BackupPreview, BackupSummary, Book, BookCopy, BookInput, CopyInput, ImportMode, ImportPreview, ImportSummary, Layout, Relocated, Settings } from "./types";
import { createWebApi } from "./webdb";
import { exportCsvText } from "./library";
import { makeTemplate } from "./bookcase/model";
import type { Template } from "./bookcase/types";

export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface Api {
  listBooks(trashed: boolean): Promise<Book[]>;
  addBook(input: BookInput): Promise<Book>;
  updateBook(id: number, input: BookInput): Promise<Book>;
  trashBook(id: number): Promise<void>;
  restoreBook(id: number): Promise<void>;
  purgeBook(id: number): Promise<void>;
  emptyTrash(): Promise<number>;
  getSettings(): Promise<Settings>;
  chooseDataDir(title: string): Promise<Relocated | null>;
  resetDataDir(): Promise<Relocated>;
  /** Asks where to save, then writes the live records as CSV; `ids` limits it to those records. */
  exportCsv(title: string, ids?: number[]): Promise<string | null>;
  /** Desktop: asks for a CSV file and returns its text; `null` if the dialog was cancelled. */
  pickCsv(title: string): Promise<string | null>;
  /** CSV text in and out; the UI layer deals with sharing and file choosing (mobile, browser). */
  exportCsvText(ids?: number[]): Promise<string>;
  /** Counts what importing `text` would do, without changing anything. */
  previewImportCsv(text: string): Promise<ImportPreview>;
  importCsvText(text: string, mode: ImportMode): Promise<ImportSummary>;

  // ----- "where is it": bookcase layouts, copies and their places -----
  getLayout(): Promise<Layout>;
  /** Replaces the whole layout. Resolves to how many copies lost their place because it no longer exists. */
  saveLayout(layout: Layout): Promise<number>;
  /** Every copy, also those of trashed books. */
  listCopies(): Promise<BookCopy[]>;
  /** Another, unplaced copy of a book (librarian mode). */
  addCopy(bookUid: string): Promise<BookCopy>;
  /** Sets a copy's place and note; the place must exist in the layout. */
  updateCopy(uid: string, input: CopyInput): Promise<BookCopy>;
  /** A book's last copy cannot be deleted. */
  deleteCopy(uid: string): Promise<void>;
  getLibrarianMode(): Promise<boolean>;
  setLibrarianMode(on: boolean): Promise<void>;

  // ----- full backup (JSON): books, copies, places and layouts together -----
  /** Desktop: asks where to save, then writes the full backup; resolves to the path, or `null` if cancelled. */
  exportBackup(title: string, fileName: string): Promise<string | null>;
  /** Desktop: asks for a backup file and returns its text; `null` if cancelled. */
  pickBackup(title: string): Promise<string | null>;
  /** Backup text in and out; the UI layer deals with sharing and file choosing (mobile, browser). */
  exportBackupText(): Promise<string>;
  /** Counts what is in a backup file, without changing anything. Rejects when it is not a valid backup. */
  previewBackup(text: string): Promise<BackupPreview>;
  importBackupText(text: string, mode: BackupMode): Promise<BackupSummary>;
}

async function tauriApi(): Promise<Api> {
  const { invoke } = await import("@tauri-apps/api/core");
  return {
    listBooks: (trashed) => invoke("list_books", { trashed }),
    addBook: (input) => invoke("add_book", { input }),
    updateBook: (id, input) => invoke("update_book", { id, input }),
    trashBook: (id) => invoke("trash_book", { id }),
    restoreBook: (id) => invoke("restore_book", { id }),
    purgeBook: (id) => invoke("purge_book", { id }),
    emptyTrash: () => invoke("empty_trash"),
    getSettings: () => invoke("get_settings"),
    chooseDataDir: (title) => invoke("choose_data_dir", { title }),
    resetDataDir: () => invoke("reset_data_dir"),
    exportCsv: (title, ids) => invoke("export_csv", { title, ids: ids ?? null }),
    pickCsv: (title) => invoke("pick_csv", { title }),
    exportCsvText: (ids) => invoke("export_csv_text", { ids: ids ?? null }),
    previewImportCsv: (text) => invoke("preview_import_csv", { text }),
    importCsvText: (text, mode) => invoke("import_csv_text", { text, mode }),
    getLayout: () => invoke("get_layout"),
    saveLayout: (layout) => invoke("save_layout", { layout }),
    listCopies: () => invoke("list_copies"),
    addCopy: (bookUid) => invoke("add_copy", { bookUid }),
    updateCopy: (uid, input) => invoke("update_copy", { uid, input }),
    deleteCopy: (uid) => invoke("delete_copy", { uid }),
    getLibrarianMode: () => invoke("get_librarian_mode"),
    setLibrarianMode: (on) => invoke("set_librarian_mode", { on }),
    exportBackup: (title, fileName) => invoke("export_backup", { title, fileName }),
    pickBackup: (title) => invoke("pick_backup", { title }),
    exportBackupText: () => invoke("export_backup_text"),
    previewBackup: (text) => invoke("preview_backup", { text }),
    importBackupText: (text, mode) => invoke("import_backup_text", { text, mode }),
  };
}

// ----- browser-only mock (development aid; not shipped behaviour) ------------------------------

function mockApi(): Api {
  const KEY = "mybooksort.mock";
  const load = (): Book[] => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to seed */
    }
    const now = Date.now();
    const seed = (i: number, title: string, author: string, extra: Partial<Book>): Book => ({
      id: i, uid: `mock${i}`, title, author, publisher: "", tags: [], description: "", format: "",
      createdAt: now - i * 1000, updatedAt: now - i * 1000, deletedAt: null, ...extra,
    });
    return [
      seed(1, "Meditations", "Marcus Aurelius", { publisher: "Penguin Classics", tags: ["philosophy", "stoic"], format: "ebook", description: "Personal notes of a Roman emperor on how to live well and keep perspective." }),
      seed(2, "Crime and Punishment", "Fyodor Dostoevsky", { tags: ["novel", "classic"], format: "physical", description: "A student's murder and its psychological aftermath in St Petersburg." }),
      seed(3, "채식주의자", "한강", { publisher: "창비", tags: ["소설"], format: "physical", description: "한국 현대 소설." }),
      seed(4, "Serious Cryptography", "Jean-Philippe Aumasson", { publisher: "No Starch Press", tags: ["security", "crypto"], format: "edoc", description: "A practical introduction to modern encryption." }),
    ];
  };
  let books = load();
  const loadExtra = (): { layout: Layout; copies: BookCopy[] } => {
    try {
      const raw = localStorage.getItem(KEY + ".places");
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to the sample */
    }
    let n = 0;
    const newId = () => `sc${++n}`;
    const wide = makeTemplate("tpl-3tier", "3-tier (3,2,3)", [3, 2, 3], newId);
    const narrow = makeTemplate("tpl-4x2", "2-tier (4,4)", [4, 4], newId);
    const lay: Layout = {
      templates: [wide, narrow],
      floors: [
        { id: "floor-1", name: "1F", cols: 12, rows: 14, items: [
          { id: "case-living", label: "Living room", x: 1, y: 1, w: 4, h: 1, rot: 0, templateId: wide.id },
          { id: "case-study", label: "Study", x: 7, y: 1, w: 3, h: 1, rot: 0, templateId: narrow.id },
        ] },
        { id: "floor-2", name: "2F", cols: 12, rows: 14, items: [{ id: "case-bed", label: "Bedroom", x: 2, y: 3, w: 4, h: 1, rot: 90, templateId: wide.id }] },
      ],
    };
    const cell = (tpl: Template, tier: number, cellNo: number) => tpl.tiers[tier].cells[cellNo].id;
    const at = (book: number, bookcaseUid: string, cellUid: string, note = ""): BookCopy => ({
      uid: `mockc${book}`, bookUid: `mock${book}`, bookcaseUid, cellUid, note, createdAt: 0, updatedAt: 0,
    });
    // Book 4 stays unplaced on purpose, to try `loc:none` and the "not placed" group.
    return { layout: lay, copies: [at(1, "case-living", cell(wide, 0, 0)), at(2, "case-living", cell(wide, 2, 1), "back row"), at(3, "case-study", cell(narrow, 1, 3))] };
  };
  const extra = loadExtra();
  let layout = extra.layout;
  let copies = extra.copies;
  const saveExtra = () => { try { localStorage.setItem(KEY + ".places", JSON.stringify({ layout, copies })); } catch { /* ignore */ } };
  /** One copy per book at least: books added since the last call get an unplaced one. */
  const syncCopies = (): BookCopy[] => {
    const uids = new Set(books.map((b) => b.uid));
    copies = copies.filter((c) => uids.has(c.bookUid));
    for (const b of books) {
      if (!copies.some((c) => c.bookUid === b.uid)) copies.push({ uid: `c-${b.uid}`, bookUid: b.uid, bookcaseUid: null, cellUid: null, note: "", createdAt: b.createdAt, updatedAt: b.createdAt });
    }
    return copies;
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(books)); } catch { /* ignore */ } };
  const clean = (i: BookInput): BookInput => {
    if (!i.title.trim()) throw new Error("title is required");
    const tags: string[] = [];
    for (const raw of i.tags) {
      const tg = raw.trim().replace(/^#+/, "").replace(/\s+/g, "-");
      if (tg && !tags.some((x) => x.toLowerCase() === tg.toLowerCase())) tags.push(tg);
    }
    return { ...i, title: i.title.trim(), author: /^n\/a$/i.test(i.author.trim()) ? "" : i.author.trim(), publisher: i.publisher.trim(), description: i.description.trim(), tags };
  };
  const find = (id: number) => { const b = books.find((x) => x.id === id); if (!b) throw new Error("not found"); return b; };
  const unavailable = () => Promise.reject(new Error("Not available in the browser preview."));
  return {
    listBooks: async (trashed) => books.filter((b) => (b.deletedAt !== null) === trashed).map((b) => ({ ...b })),
    addBook: async (input) => {
      const now = Date.now();
      const b: Book = { ...clean(input), id: Math.max(0, ...books.map((x) => x.id)) + 1, uid: Math.random().toString(16).slice(2).padEnd(16, "0"), createdAt: now, updatedAt: now, deletedAt: null };
      books = [b, ...books]; save(); return { ...b };
    },
    updateBook: async (id, input) => { const b = find(id); Object.assign(b, clean(input), { updatedAt: Date.now() }); save(); return { ...b }; },
    trashBook: async (id) => { find(id).deletedAt = Date.now(); save(); },
    restoreBook: async (id) => { find(id).deletedAt = null; save(); },
    purgeBook: async (id) => { find(id); books = books.filter((b) => b.id !== id); save(); },
    emptyTrash: async () => { const n = books.filter((b) => b.deletedAt !== null).length; books = books.filter((b) => b.deletedAt === null); save(); return n; },
    getSettings: async () => ({ dataDir: "(browser preview: localStorage)", defaultDataDir: "", isDefault: true, warning: null, version: new URLSearchParams(location.search).get("v") ?? "dev", mobile: new URLSearchParams(location.search).has("mobile") }),
    chooseDataDir: unavailable,
    resetDataDir: unavailable,
    exportCsv: unavailable,
    pickCsv: unavailable,
    exportCsvText: async (ids) => exportCsvText(books.filter((b) => b.deletedAt === null && (!ids || ids.includes(b.id)))),
    previewImportCsv: unavailable,
    importCsvText: unavailable,
    // Layout and copies live in localStorage too, with a sample layout so the location features can be tried.
    // Full backup needs the real storage (?idb=1).
    getLayout: async () => ({ ...structuredClone(layout) }),
    saveLayout: async (next) => {
      layout = structuredClone(next);
      const cells = new Set(layout.templates.flatMap((tp) => tp.tiers.flatMap((tr) => tr.cells.map((c) => c.id))));
      const cases = new Map(layout.floors.flatMap((f) => f.items.map((it) => [it.id, it.templateId] as const)));
      const ids = new Set(layout.templates.map((tp) => tp.id));
      let cleared = 0;
      for (const c of copies) {
        if (!c.cellUid) continue;
        const tid = c.bookcaseUid ? cases.get(c.bookcaseUid) : undefined;
        if (!tid || !ids.has(tid) || !cells.has(c.cellUid)) {
          c.bookcaseUid = null;
          c.cellUid = null;
          cleared++;
        }
      }
      saveExtra();
      return cleared;
    },
    listCopies: async () => syncCopies().map((c) => ({ ...c })),
    addCopy: async (bookUid) => {
      const now = Date.now();
      const c: BookCopy = { uid: `c${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, bookUid, bookcaseUid: null, cellUid: null, note: "", createdAt: now, updatedAt: now };
      syncCopies().push(c);
      saveExtra();
      return { ...c };
    },
    updateCopy: async (uid, input) => {
      const c = syncCopies().find((x) => x.uid === uid);
      if (!c) throw new Error("not found");
      Object.assign(c, input, { updatedAt: Date.now() });
      saveExtra();
      return { ...c };
    },
    deleteCopy: async (uid) => {
      const mine = syncCopies().find((c) => c.uid === uid);
      if (mine && copies.filter((c) => c.bookUid === mine.bookUid).length <= 1) throw new Error("A book keeps at least one copy.");
      copies = copies.filter((c) => c.uid !== uid);
      saveExtra();
    },
    getLibrarianMode: async () => localStorage.getItem(KEY + ".librarian") === "1",
    setLibrarianMode: async (on) => { localStorage.setItem(KEY + ".librarian", on ? "1" : "0"); },
    exportBackup: unavailable,
    pickBackup: unavailable,
    exportBackupText: unavailable,
    previewBackup: unavailable,
    importBackupText: unavailable,
  };
}

const useMock = import.meta.env.DEV && !new URLSearchParams(location.search).has("idb");
export const api: Promise<Api> = inTauri ? tauriApi() : Promise.resolve(useMock ? mockApi() : createWebApi());
