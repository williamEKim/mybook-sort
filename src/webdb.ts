// Browser (PWA) storage: the `Api` backed by IndexedDB. Everything stays inside this browser's
// storage for this site; nothing is sent anywhere. Record rules live in library.ts.
//
// IndexedDB transactions close as soon as no request is pending, so every step below is issued from
// inside the previous request's callback and never waits on anything else in between.

import { cleanInput, exportCsvText, newUid, planImport, sortLive, sortTrash } from "./library";
import type { Api } from "./api";
import type { Book, BookInput, ImportPreview, ImportSummary, Settings } from "./types";

const DB_NAME = "mybooksort";
const DB_VERSION = 1;
const BOOKS = "books";
const META = "meta";

declare const __APP_VERSION__: string;

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      // Version 1. Later versions add `if (event.oldVersion < N)` blocks here.
      if (!db.objectStoreNames.contains(BOOKS)) {
        const s = db.createObjectStore(BOOKS, { keyPath: "id", autoIncrement: true });
        s.createIndex("uid", "uid", { unique: true });
      }
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab upgrading the schema must not be blocked by this connection.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error("could not open the browser database"));
    req.onblocked = () => reject(new Error("the browser database is blocked by another tab"));
  });
}

type Fail = (err: unknown) => void;

/** Errors thrown inside an IndexedDB callback would not reach the caller, so route them to `fail`. */
function guard(fail: Fail, fn: () => void): void {
  try {
    fn();
  } catch (err) {
    fail(err);
  }
}

export function createWebApi(factory: IDBFactory = indexedDB): Api {
  const dbPromise = openDb(factory);

  /** Runs `body` inside one transaction; `done(value)` supplies the result, which is returned once the transaction commits. */
  async function transact<T>(mode: IDBTransactionMode, body: (books: IDBObjectStore, done: (v: T) => void, fail: Fail) => void): Promise<T> {
    const db = await dbPromise;
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(BOOKS, mode);
      let result: T;
      let failed = false;
      const fail: Fail = (err) => {
        if (failed) return;
        failed = true;
        try {
          tx.abort();
        } catch {
          /* already finished */
        }
        reject(err instanceof Error ? err : new Error(String(err)));
      };
      tx.oncomplete = () => !failed && resolve(result);
      tx.onerror = () => fail(tx.error ?? new Error("database error"));
      tx.onabort = () => fail(tx.error ?? new Error("database transaction aborted"));
      try {
        body(tx.objectStore(BOOKS), (v) => (result = v), fail);
      } catch (err) {
        fail(err);
      }
    });
  }

  const getAll = (s: IDBObjectStore, fail: Fail, then: (books: Book[]) => void) => {
    const r = s.getAll();
    r.onsuccess = () => guard(fail, () => then(r.result as Book[]));
    r.onerror = () => fail(r.error);
  };
  const getOne = (s: IDBObjectStore, id: number, fail: Fail, then: (b: Book) => void) => {
    const r = s.get(id);
    r.onsuccess = () => guard(fail, () => (r.result ? then(r.result as Book) : fail(new Error("record not found"))));
    r.onerror = () => fail(r.error);
  };
  const put = (s: IDBObjectStore, b: Book, fail: Fail, then: () => void) => {
    const r = s.put(b);
    r.onsuccess = then;
    r.onerror = () => fail(r.error);
  };

  const unavailable = () => Promise.reject(new Error("Not available in the browser version."));

  return {
    listBooks: (trashed) =>
      transact<Book[]>("readonly", (s, done, fail) =>
        getAll(s, fail, (all) => done(trashed ? sortTrash(all.filter((b) => b.deletedAt !== null)) : sortLive(all.filter((b) => b.deletedAt === null)))),
      ),

    addBook: (input: BookInput) =>
      transact<Book>("readwrite", (s, done, fail) => {
        const i = cleanInput(input);
        const now = Date.now();
        const draft = { ...i, uid: newUid(), createdAt: now, updatedAt: now, deletedAt: null };
        const r = s.add(draft);
        r.onsuccess = () => done({ ...draft, id: r.result as number });
        r.onerror = () => fail(r.error);
      }),

    updateBook: (id, input) =>
      transact<Book>("readwrite", (s, done, fail) => {
        const i = cleanInput(input);
        getOne(s, id, fail, (b) => {
          const next: Book = { ...b, ...i, updatedAt: Date.now() };
          put(s, next, fail, () => done(next));
        });
      }),

    trashBook: (id) =>
      transact<void>("readwrite", (s, done, fail) =>
        getOne(s, id, fail, (b) => {
          if (b.deletedAt !== null) return fail(new Error("record not found"));
          put(s, { ...b, deletedAt: Date.now() }, fail, () => done());
        }),
      ),

    restoreBook: (id) =>
      transact<void>("readwrite", (s, done, fail) =>
        getOne(s, id, fail, (b) => {
          if (b.deletedAt === null) return fail(new Error("record not found"));
          put(s, { ...b, deletedAt: null }, fail, () => done());
        }),
      ),

    purgeBook: (id) =>
      transact<void>("readwrite", (s, done, fail) =>
        getOne(s, id, fail, (b) => {
          if (b.deletedAt === null) return fail(new Error("record not found"));
          const r = s.delete(id);
          r.onsuccess = () => done();
          r.onerror = () => fail(r.error);
        }),
      ),

    emptyTrash: () =>
      transact<number>("readwrite", (s, done, fail) =>
        getAll(s, fail, (all) => {
          const trashed = all.filter((b) => b.deletedAt !== null);
          done(trashed.length);
          for (const b of trashed) s.delete(b.id).onerror = (e) => fail((e.target as IDBRequest).error);
        }),
      ),

    getSettings: async (): Promise<Settings> => ({
      dataDir: "",
      defaultDataDir: "",
      isDefault: true,
      warning: null,
      version: typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev",
      mobile: true,
      web: true,
    }),

    chooseDataDir: unavailable,
    resetDataDir: unavailable,
    exportCsv: unavailable,
    pickCsv: unavailable,

    exportCsvText: (ids) =>
      transact<string>("readonly", (s, done, fail) =>
        getAll(s, fail, (all) => {
          const pick = ids ? new Set(ids) : null;
          done(exportCsvText(sortLive(all.filter((b) => b.deletedAt === null && (!pick || pick.has(b.id))))));
        })),

    previewImportCsv: (text): Promise<ImportPreview> =>
      transact<ImportPreview>("readonly", (s, done, fail) =>
        getAll(s, fail, (all) => {
          const plan = planImport(text, all.filter((b) => b.deletedAt === null), "skip");
          done({ new: plan.adds.length, existing: plan.matched, ignored: plan.ignored });
        }),
      ),

    importCsvText: (text, mode): Promise<ImportSummary> =>
      transact<ImportSummary>("readwrite", (s, done, fail) =>
        getAll(s, fail, (all) => {
          const live = all.filter((b) => b.deletedAt === null);
          const plan = planImport(text, live, mode);
          const byId = new Map(live.map((b) => [b.id, b]));
          const now = Date.now();
          for (const i of plan.adds) {
            const r = s.add({ ...i, uid: newUid(), createdAt: now, updatedAt: now, deletedAt: null });
            r.onerror = () => fail(r.error);
          }
          for (const u of plan.updates) {
            const r = s.put({ ...byId.get(u.id)!, ...u.input, updatedAt: now });
            r.onerror = () => fail(r.error);
          }
          done({
            added: plan.adds.length,
            updated: plan.updates.length,
            unchanged: plan.unchanged,
            skipped: plan.ignored + (mode === "skip" ? plan.matched : 0),
          });
        }),
      ),
  };
}
