// Browser (PWA) storage: the `Api` backed by IndexedDB. Everything stays inside this browser's
// storage for this site; nothing is sent anywhere. Record rules live in library.ts.
//
// IndexedDB transactions close as soon as no request is pending, so every step below is issued from
// inside the previous request's callback and never waits on anything else in between.

import { backupText, buildBackup, checkCopyInput, checkLayout, clearedCopies, parseBackup, planBackup, previewBackup } from "./backupfile";
import { cleanInput, exportCsvText, newUid, planImport, sortLive, sortTrash } from "./library";
import type { Api } from "./api";
import type { BackupSummary, Book, BookCopy, BookInput, ImportPreview, ImportSummary, Layout, Settings } from "./types";

const DB_NAME = "mybooksort";
const DB_VERSION = 2;
const BOOKS = "books";
const META = "meta";
const COPIES = "copies";
const TEMPLATES = "templates";
const FLOORS = "floors";
const MAX_COPIES_PER_BOOK = 99;
const LIBRARIAN_KEY = "librarianMode";

/** A layout document as stored: its uid is the document's own id. */
interface LayoutRow {
  uid: string;
  position: number;
  doc: unknown;
  updatedAt: number;
}

/** Every store a transaction can touch; one transaction always covers all of them. */
interface Stores {
  books: IDBObjectStore;
  copies: IDBObjectStore;
  templates: IDBObjectStore;
  floors: IDBObjectStore;
  meta: IDBObjectStore;
}

const newCopy = (bookUid: string, now: number): BookCopy => ({ uid: newUid(), bookUid, bookcaseUid: null, cellUid: null, note: "", createdAt: now, updatedAt: now });
const byCreated = (a: BookCopy, b: BookCopy) => a.createdAt - b.createdAt || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0);
const layoutOf = (templates: LayoutRow[], floors: LayoutRow[]): Layout => ({
  templates: templates.sort((a, b) => a.position - b.position).map((r) => r.doc as Layout["templates"][number]),
  floors: floors.sort((a, b) => a.position - b.position).map((r) => r.doc as Layout["floors"][number]),
});

declare const __APP_VERSION__: string;

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      // Version 1.
      if (!db.objectStoreNames.contains(BOOKS)) {
        const s = db.createObjectStore(BOOKS, { keyPath: "id", autoIncrement: true });
        s.createIndex("uid", "uid", { unique: true });
      }
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
      // Version 2: "where is it". Same shapes as the SQLite tables of schema v3.
      if (event.oldVersion < 2) {
        const copies = db.createObjectStore(COPIES, { keyPath: "uid" });
        copies.createIndex("bookUid", "bookUid");
        db.createObjectStore(TEMPLATES, { keyPath: "uid" });
        db.createObjectStore(FLOORS, { keyPath: "uid" });
        // Every existing book gets its one (unplaced) copy.
        const books = req.transaction!.objectStore(BOOKS).getAll();
        books.onsuccess = () => {
          for (const b of books.result as Book[]) copies.add({ ...newCopy(b.uid, b.createdAt), updatedAt: b.updatedAt });
        };
      }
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

  /**
   * Runs `body` inside one transaction over all stores; `done(value)` supplies the result, which is returned once the
   * transaction commits. `s` is the books store (kept first so most callers stay short); `all` has the others.
   */
  async function transact<T>(mode: IDBTransactionMode, body: (s: IDBObjectStore, done: (v: T) => void, fail: Fail, all: Stores) => void): Promise<T> {
    const db = await dbPromise;
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction([BOOKS, COPIES, TEMPLATES, FLOORS, META], mode);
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
      const all: Stores = { books: tx.objectStore(BOOKS), copies: tx.objectStore(COPIES), templates: tx.objectStore(TEMPLATES), floors: tx.objectStore(FLOORS), meta: tx.objectStore(META) };
      try {
        body(all.books, (v) => (result = v), fail, all);
      } catch (err) {
        fail(err);
      }
    });
  }

  /** Reads several stores at once and calls `then` when all of them have arrived. */
  const readAll = (stores: IDBObjectStore[], fail: Fail, then: (results: unknown[][]) => void) => {
    const results: unknown[][] = new Array(stores.length);
    let left = stores.length;
    stores.forEach((st, i) => {
      const r = st.getAll();
      r.onsuccess = () => {
        results[i] = r.result;
        if (--left === 0) guard(fail, () => then(results));
      };
      r.onerror = () => fail(r.error);
    });
  };
  const add = (st: IDBObjectStore, value: unknown, fail: Fail) => {
    st.add(value).onerror = (e) => fail((e.target as IDBRequest).error);
  };
  const putMeta = (st: IDBObjectStore, key: string, value: unknown, fail: Fail) => {
    st.put(value, key).onerror = (e) => fail((e.target as IDBRequest).error);
  };
  const putRow = (st: IDBObjectStore, value: unknown, fail: Fail) => {
    st.put(value).onerror = (e) => fail((e.target as IDBRequest).error);
  };
  /** Removes every copy of the books with these uids. */
  const deleteCopiesOf = (all: Stores, uids: string[], fail: Fail) => {
    for (const uid of uids) {
      const r = all.copies.index("bookUid").getAllKeys(uid);
      r.onsuccess = () => {
        for (const k of r.result) all.copies.delete(k).onerror = (e) => fail((e.target as IDBRequest).error);
      };
      r.onerror = () => fail(r.error);
    }
  };
  const writeLayout = (all: Stores, layout: Layout, now: number, fail: Fail) => {
    all.templates.clear();
    all.floors.clear();
    layout.templates.forEach((doc, i) => putRow(all.templates, { uid: doc.id, position: i, doc, updatedAt: now } satisfies LayoutRow, fail));
    layout.floors.forEach((doc, i) => putRow(all.floors, { uid: doc.id, position: i, doc, updatedAt: now } satisfies LayoutRow, fail));
  };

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
      transact<Book>("readwrite", (s, done, fail, all) => {
        const i = cleanInput(input);
        const now = Date.now();
        const draft = { ...i, uid: newUid(), createdAt: now, updatedAt: now, deletedAt: null };
        const r = s.add(draft);
        r.onsuccess = () => done({ ...draft, id: r.result as number });
        r.onerror = () => fail(r.error);
        add(all.copies, newCopy(draft.uid, now), fail); // every book always has at least one copy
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
      transact<void>("readwrite", (s, done, fail, all) =>
        getOne(s, id, fail, (b) => {
          if (b.deletedAt === null) return fail(new Error("record not found"));
          deleteCopiesOf(all, [b.uid], fail);
          const r = s.delete(id);
          r.onsuccess = () => done();
          r.onerror = () => fail(r.error);
        }),
      ),

    emptyTrash: () =>
      transact<number>("readwrite", (s, done, fail, stores) =>
        getAll(s, fail, (all) => {
          const trashed = all.filter((b) => b.deletedAt !== null);
          done(trashed.length);
          deleteCopiesOf(stores, trashed.map((b) => b.uid), fail);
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
      transact<ImportSummary>("readwrite", (s, done, fail, stores) =>
        getAll(s, fail, (all) => {
          const live = all.filter((b) => b.deletedAt === null);
          const plan = planImport(text, live, mode);
          const byId = new Map(live.map((b) => [b.id, b]));
          const now = Date.now();
          for (const i of plan.adds) {
            const uid = newUid();
            const r = s.add({ ...i, uid, createdAt: now, updatedAt: now, deletedAt: null });
            r.onerror = () => fail(r.error);
            add(stores.copies, newCopy(uid, now), fail);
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

    // ----- "where is it" ---------------------------------------------------------------------------

    getLayout: () =>
      transact<Layout>("readonly", (_s, done, fail, all) =>
        readAll([all.templates, all.floors], fail, ([t, f]) => done(layoutOf(t as LayoutRow[], f as LayoutRow[]))),
      ),

    saveLayout: (layout) =>
      transact<number>("readwrite", (_s, done, fail, all) => {
        checkLayout(layout);
        readAll([all.copies], fail, ([copies]) => {
          const now = Date.now();
          const cleared = clearedCopies(copies as BookCopy[], layout, now);
          writeLayout(all, layout, now, fail);
          for (const c of cleared) putRow(all.copies, c, fail);
          done(cleared.length);
        });
      }),

    listCopies: () =>
      transact<BookCopy[]>("readonly", (_s, done, fail, all) => readAll([all.copies], fail, ([copies]) => done((copies as BookCopy[]).sort(byCreated)))),

    addCopy: (bookUid) =>
      transact<BookCopy>("readwrite", (s, done, fail, all) => {
        const r = s.index("uid").get(bookUid);
        r.onsuccess = () =>
          guard(fail, () => {
            if (!r.result) return fail(new Error("record not found"));
            const n = all.copies.index("bookUid").count(bookUid);
            n.onsuccess = () =>
              guard(fail, () => {
                if (n.result >= MAX_COPIES_PER_BOOK) return fail(new Error(`a book can have at most ${MAX_COPIES_PER_BOOK} copies`));
                const copy = newCopy(bookUid, Date.now());
                add(all.copies, copy, fail);
                done(copy);
              });
            n.onerror = () => fail(n.error);
          });
        r.onerror = () => fail(r.error);
      }),

    updateCopy: (uid, input) =>
      transact<BookCopy>("readwrite", (_s, done, fail, all) => {
        const r = all.copies.get(uid);
        r.onsuccess = () =>
          guard(fail, () => {
            const copy = r.result as BookCopy | undefined;
            if (!copy) return fail(new Error("record not found"));
            readAll([all.templates, all.floors], fail, ([t, f]) => {
              const next: BookCopy = { ...copy, ...checkCopyInput(layoutOf(t as LayoutRow[], f as LayoutRow[]), input), updatedAt: Date.now() };
              putRow(all.copies, next, fail);
              done(next);
            });
          });
        r.onerror = () => fail(r.error);
      }),

    deleteCopy: (uid) =>
      transact<void>("readwrite", (_s, done, fail, all) => {
        const r = all.copies.get(uid);
        r.onsuccess = () =>
          guard(fail, () => {
            const copy = r.result as BookCopy | undefined;
            if (!copy) return fail(new Error("record not found"));
            const n = all.copies.index("bookUid").count(copy.bookUid);
            n.onsuccess = () =>
              guard(fail, () => {
                if (n.result <= 1) return fail(new Error("a book always keeps at least one copy"));
                all.copies.delete(uid).onerror = (e) => fail((e.target as IDBRequest).error);
                done();
              });
            n.onerror = () => fail(n.error);
          });
        r.onerror = () => fail(r.error);
      }),

    getLibrarianMode: () =>
      transact<boolean>("readonly", (_s, done, fail, all) => {
        const r = all.meta.get(LIBRARIAN_KEY);
        r.onsuccess = () => done(r.result === true);
        r.onerror = () => fail(r.error);
      }),

    setLibrarianMode: (on) =>
      transact<void>("readwrite", (_s, done, fail, all) => {
        putMeta(all.meta, LIBRARIAN_KEY, on, fail);
        done();
      }),

    // ----- full backup -------------------------------------------------------------------------------

    exportBackup: unavailable,
    pickBackup: unavailable,

    exportBackupText: () =>
      transact<string>("readonly", (s, done, fail, all) => {
        const m = all.meta.get(LIBRARIAN_KEY);
        m.onerror = () => fail(m.error);
        m.onsuccess = () =>
          readAll([s, all.copies, all.templates, all.floors], fail, ([books, copies, t, f]) =>
            done(backupText(buildBackup(books as Book[], copies as BookCopy[], layoutOf(t as LayoutRow[], f as LayoutRow[]), m.result === true, Date.now()))),
          );
      }),

    previewBackup: async (text) => {
      const file = parseBackup(text);
      return transact<ReturnType<typeof previewBackup>>("readonly", (s, done, fail) =>
        getAll(s, fail, (books) => done(previewBackup(file, new Set(books.map((b) => b.uid))))),
      );
    },

    importBackupText: async (text, mode) => {
      const file = parseBackup(text);
      return transact<BackupSummary>("readwrite", (s, done, fail, all) =>
        readAll([s, all.copies, all.templates, all.floors], fail, ([books, copies, t, f]) => {
          const now = Date.now();
          const state = { bookUids: new Set((books as Book[]).map((b) => b.uid)), copies: copies as BookCopy[], layout: layoutOf(t as LayoutRow[], f as LayoutRow[]) };
          const plan = planBackup(file, state, mode, now);
          if (plan.replace) {
            s.clear();
            all.copies.clear();
          }
          for (const b of plan.booksToAdd) add(s, b, fail);
          for (const c of plan.copiesToAdd) add(all.copies, c, fail);
          for (const c of plan.copiesToUpdate) putRow(all.copies, c, fail);
          writeLayout(all, plan.layout, now, fail);
          if (plan.librarianMode !== null) putMeta(all.meta, LIBRARIAN_KEY, plan.librarianMode, fail);
          done(plan.summary);
        }),
      );
    },
  };
}
