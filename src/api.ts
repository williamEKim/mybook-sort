// Thin wrapper over the Rust commands. When the page runs in a normal browser (npm run dev,
// without Tauri) an in-memory/localStorage mock with sample books is used so the UI can still be developed.
// Production browser builds (the PWA) use IndexedDB instead; in dev, add ?idb=1 to try it.

import type { Book, BookInput, ImportMode, ImportPreview, ImportSummary, Relocated, Settings } from "./types";
import { createWebApi } from "./webdb";
import { exportCsvText } from "./library";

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
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(books)); } catch { /* ignore */ } };
  const clean = (i: BookInput): BookInput => {
    if (!i.title.trim() || !i.author.trim()) throw new Error("title and author are required");
    const tags: string[] = [];
    for (const raw of i.tags) {
      const tg = raw.trim().replace(/^#+/, "").replace(/\s+/g, "-");
      if (tg && !tags.some((x) => x.toLowerCase() === tg.toLowerCase())) tags.push(tg);
    }
    return { ...i, title: i.title.trim(), author: i.author.trim(), publisher: i.publisher.trim(), description: i.description.trim(), tags };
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
  };
}

const useMock = import.meta.env.DEV && !new URLSearchParams(location.search).has("idb");
export const api: Promise<Api> = inTauri ? tauriApi() : Promise.resolve(useMock ? mockApi() : createWebApi());
