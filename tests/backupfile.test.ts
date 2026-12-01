import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Api } from "../src/api";
import { BACKUP_VERSION, backupText, buildBackup, parseBackup, planBackup, validPlaces } from "../src/backupfile";
import { makeTemplate } from "../src/bookcase/model";
import type { Template } from "../src/bookcase/types";
import type { Floor } from "../src/floorplan/types";
import type { BookCopy, BookInput, Layout } from "../src/types";
import { createWebApi } from "../src/webdb";

const FIXTURE = readFileSync(new URL("./fixtures/backup-v1.json", import.meta.url), "utf8");
const fixture = () => JSON.parse(FIXTURE) as Record<string, any>;
const withoutTime = (v: Record<string, unknown>) => {
  const { exportedAt: _t, ...rest } = v;
  return rest;
};
const input = (title: string, extra: Partial<BookInput> = {}): BookInput => ({ title, author: "A", publisher: "", tags: [], description: "", format: "", ...extra });
const freshApi = (): Api => createWebApi(new IDBFactory());

let n = 0;
const id = () => `id${++n}`;
function sampleLayout(): Layout {
  const t1: Template = makeTemplate("t1", "T1", [2, 1], id);
  const t2: Template = makeTemplate("t2", "T2", [1], id);
  const floor: Floor = {
    id: "f1", name: "1F", cols: 12, rows: 14,
    items: [
      { id: "case1", label: "A", x: 0, y: 0, w: 2, h: 1, rot: 0, templateId: "t1" },
      { id: "case2", label: "B", x: 4, y: 0, w: 2, h: 1, rot: 0 },
      { id: "case3", label: "C", x: 8, y: 0, w: 2, h: 1, rot: 0, templateId: "t1" },
    ],
  };
  return { templates: [t1, t2], floors: [floor] };
}
const cellOf = (l: Layout, tier: number, cell: number) => l.templates[0].tiers[tier].cells[cell].id;
const place = (l: Layout, bookcaseUid: string, tier: number, cell: number, note = "") => ({ bookcaseUid, cellUid: cellOf(l, tier, cell), note });
const noPlace = { bookcaseUid: null, cellUid: null, note: "" };

describe("backup file", () => {
  it("parses the shared fixture and writes it back unchanged", () => {
    const file = parseBackup(FIXTURE);
    expect(file.books).toHaveLength(2);
    expect(file.copies).toHaveLength(3);
    expect(file.settings.librarianMode).toBe(true);
    const books = file.books.map((b, i) => ({ ...b, id: i + 1 }));
    const out = buildBackup(books, file.copies, { templates: file.templates, floors: file.floors }, file.settings.librarianMode, file.exportedAt);
    expect(JSON.parse(backupText(out))).toEqual(JSON.parse(FIXTURE));
  });

  it("accepts a UTF-8 BOM and missing optional lists", () => {
    const f = fixture();
    delete f.copies; delete f.templates; delete f.floors; delete f.settings;
    const file = parseBackup("﻿" + JSON.stringify(f));
    expect([file.copies.length, file.templates.length, file.floors.length, file.settings.librarianMode]).toEqual([0, 0, 0, false]);
  });

  it("rejects what is not a valid backup", () => {
    const edit = (fn: (v: Record<string, any>) => void) => {
      const v = fixture();
      fn(v);
      return JSON.stringify(v);
    };
    const bad: [string, string][] = [
      ["not json", "hello"],
      ["csv", "title,author\nA,B"],
      ["wrong format", edit((v) => (v.format = "other"))],
      ["newer version", edit((v) => (v.version = BACKUP_VERSION + 1))],
      ["version 0", edit((v) => (v.version = 0))],
      ["repeated book uid", edit((v) => (v.books[1].uid = v.books[0].uid))],
      ["empty title", edit((v) => (v.books[0].title = "  "))],
      ["copy of unknown book", edit((v) => (v.copies[0].bookUid = "nope"))],
      ["half a place", edit((v) => (v.copies[0].cellUid = null))],
      ["repeated copy uid", edit((v) => (v.copies[1].uid = v.copies[0].uid))],
      ["floor without id", edit((v) => delete v.floors[0].id)],
      ["repeated template id", edit((v) => (v.templates = [v.templates[0], v.templates[0]]))],
      ["books not a list", edit((v) => (v.books = {}))],
    ];
    for (const [name, text] of bad) expect(() => parseBackup(text), name).toThrow();
  });

  it("normalises books like any other input", () => {
    const f = fixture();
    f.books[0].tags = ["#Philosophy", "philosophy", "to read"];
    f.books[0].format = "E-Book";
    const b = parseBackup(JSON.stringify(f)).books[0];
    expect(b.tags).toEqual(["Philosophy", "to-read"]);
    expect(b.format).toBe("ebook");
  });
});

describe("places", () => {
  it("lists the cells of bookcases that have a type, and only those", () => {
    const l = sampleLayout();
    const v = validPlaces(l);
    expect([...v.keys()].sort()).toEqual(["case1", "case3"]);
    expect(v.get("case1")!.size).toBe(3);
    expect(validPlaces({ ...l, templates: [] }).size).toBe(0);
  });
});

describe("planBackup", () => {
  const state = (bookUids: string[], copies: BookCopy[], layout: Layout) => ({ bookUids: new Set(bookUids), copies, layout });
  const empty: Layout = { templates: [], floors: [] };

  it("merge adds only what is missing and never touches what exists", () => {
    const file = parseBackup(FIXTURE);
    const plan = planBackup(file, state([file.books[0].uid], [file.copies[0]], { templates: file.templates, floors: file.floors }), "merge", 5);
    expect(plan.booksToAdd.map((b) => b.uid)).toEqual([file.books[1].uid]);
    expect(plan.copiesToAdd.map((c) => c.uid)).toEqual([file.copies[1].uid, file.copies[2].uid]);
    expect(plan.summary).toMatchObject({ booksAdded: 1, booksSkipped: 1, copiesAdded: 2, templatesAdded: 0, floorsAdded: 0, clearedLocations: 0, replaced: false });
    expect(plan.librarianMode).toBeNull();
  });

  it("replace starts from nothing and takes the switch", () => {
    const file = parseBackup(FIXTURE);
    const plan = planBackup(file, state(["x"], [], sampleLayout()), "replace", 5);
    expect(plan.summary).toMatchObject({ booksAdded: 2, booksSkipped: 0, copiesAdded: 3, templatesAdded: 1, floorsAdded: 1, replaced: true });
    expect(plan.librarianMode).toBe(true);
    expect(plan.layout.templates.map((t) => t.id)).toEqual(["tpl-1"]);
  });

  it("clears places the layout does not have, and counts them", () => {
    const f = fixture();
    f.floors[0].items[0].templateId = "missing";
    const plan = planBackup(parseBackup(JSON.stringify(f)), state([], [], empty), "merge", 77);
    expect(plan.summary.clearedLocations).toBe(1);
    const c = plan.copiesToAdd.find((x) => x.uid === f.copies[0].uid)!;
    expect([c.bookcaseUid, c.cellUid, c.updatedAt]).toEqual([null, null, 77]);
  });

  it("gives an added book without copies one copy", () => {
    const f = fixture();
    f.copies = [];
    const plan = planBackup(parseBackup(JSON.stringify(f)), state([], [], empty), "merge", 1);
    expect(plan.copiesToAdd).toHaveLength(2);
    expect(plan.summary.copiesAdded).toBe(0);
  });
});

describe("web storage: copies", () => {
  it("every book has one copy; purging and emptying the trash remove them", async () => {
    const api = await freshApi();
    const a = await api.addBook(input("A"));
    const b = await api.addBook(input("B"));
    await api.importCsvText("title,author\nC,X\nD,Y\n", "skip");
    let copies = await api.listCopies();
    expect(copies).toHaveLength(4);
    expect(copies.every((c) => c.bookcaseUid === null && c.cellUid === null && c.note === "")).toBe(true);
    expect(new Set(copies.map((c) => c.bookUid)).size).toBe(4);
    await api.trashBook(a.id);
    expect(await api.listCopies()).toHaveLength(4);
    await api.purgeBook(a.id);
    copies = await api.listCopies();
    expect(copies).toHaveLength(3);
    expect(copies.some((c) => c.bookUid === a.uid)).toBe(false);
    await api.trashBook(b.id);
    await api.emptyTrash();
    expect(await api.listCopies()).toHaveLength(2);
  });

  it("extra copies can be added and removed but the last one stays", async () => {
    const api = await freshApi();
    const a = await api.addBook(input("A"));
    const extra = await api.addCopy(a.uid);
    expect(await api.listCopies()).toHaveLength(2);
    await api.deleteCopy(extra.uid);
    const [last] = await api.listCopies();
    await expect(api.deleteCopy(last.uid)).rejects.toThrow(/at least one/);
    await expect(api.deleteCopy("nope")).rejects.toThrow();
    await expect(api.addCopy("nope")).rejects.toThrow();
    for (let i = 0; i < 98; i++) await api.addCopy(a.uid);
    await expect(api.addCopy(a.uid)).rejects.toThrow(/at most/);
  }, 20000);

  it("checks the place of a copy against the layout", async () => {
    const api = await freshApi();
    await api.addBook(input("A"));
    const [copy] = await api.listCopies();
    const l = sampleLayout();
    await expect(api.updateCopy(copy.uid, place(l, "case1", 0, 0))).rejects.toThrow(/does not exist/);
    expect(await api.saveLayout(l)).toBe(0);
    const ok = await api.updateCopy(copy.uid, place(l, "case1", 0, 1, "  left side "));
    expect([ok.bookcaseUid, ok.cellUid, ok.note]).toEqual(["case1", cellOf(l, 0, 1), "left side"]);
    for (const bad of [
      { bookcaseUid: "case2", cellUid: cellOf(l, 0, 0), note: "" },
      { bookcaseUid: "nope", cellUid: cellOf(l, 0, 0), note: "" },
      { bookcaseUid: "case1", cellUid: "t2-cell", note: "" },
      { bookcaseUid: "case1", cellUid: null, note: "" },
    ]) await expect(api.updateCopy(copy.uid, bad)).rejects.toThrow();
    expect((await api.listCopies())[0].cellUid).toBe(cellOf(l, 0, 1));
    const cleared = await api.updateCopy(copy.uid, noPlace);
    expect([cleared.bookcaseUid, cleared.cellUid]).toEqual([null, null]);
    await expect(api.updateCopy("nope", noPlace)).rejects.toThrow();
  });

  it("two bookcases of one type hold their own books", async () => {
    const api = await freshApi();
    const a = await api.addBook(input("A"));
    const b = await api.addBook(input("B"));
    const l = sampleLayout();
    await api.saveLayout(l);
    const copies = await api.listCopies();
    const ca = copies.find((c) => c.bookUid === a.uid)!;
    const cb = copies.find((c) => c.bookUid === b.uid)!;
    await api.updateCopy(ca.uid, place(l, "case1", 0, 0));
    await api.updateCopy(cb.uid, place(l, "case3", 0, 0));
    const smaller: Layout = { ...l, floors: [{ ...l.floors[0], items: l.floors[0].items.filter((i) => i.id !== "case1") }] };
    expect(await api.saveLayout(smaller)).toBe(1);
    const after = await api.listCopies();
    expect(after.find((c) => c.bookUid === a.uid)!.bookcaseUid).toBeNull();
    expect(after.find((c) => c.bookUid === b.uid)!.bookcaseUid).toBe("case3");
  });
});

describe("web storage: layout and switch", () => {
  it("keeps the layout in order and rejects bad ones", async () => {
    const api = await freshApi();
    expect(await api.getLayout()).toEqual({ templates: [], floors: [] });
    const l = sampleLayout();
    await api.saveLayout(l);
    expect(await api.getLayout()).toEqual(l);
    await api.saveLayout({ ...l, templates: [...l.templates].reverse() });
    expect((await api.getLayout()).templates.map((t) => t.id)).toEqual(["t2", "t1"]);
    await expect(api.saveLayout({ ...l, templates: [l.templates[0], l.templates[0]] })).rejects.toThrow(/repeated/);
    expect((await api.getLayout()).templates.map((t) => t.id)).toEqual(["t2", "t1"]);
  });

  it("librarian mode is off by default and remembered", async () => {
    const f = new IDBFactory();
    const api = createWebApi(f);
    expect(await api.getLibrarianMode()).toBe(false);
    await api.setLibrarianMode(true);
    expect(await createWebApi(f).getLibrarianMode()).toBe(true);
    await api.setLibrarianMode(false);
    expect(await api.getLibrarianMode()).toBe(false);
  });
});

describe("web storage: full backup", () => {
  it("imports the shared fixture and writes exactly the same file back", async () => {
    const api = await freshApi();
    const s = await api.importBackupText(FIXTURE, "replace");
    expect(s).toMatchObject({ booksAdded: 2, copiesAdded: 3, templatesAdded: 1, floorsAdded: 1, clearedLocations: 0, replaced: true });
    expect(await api.getLibrarianMode()).toBe(true);
    expect(withoutTime(JSON.parse(await api.exportBackupText()))).toEqual(withoutTime(fixture()));
  });

  it("a whole library survives export and import into an empty one", async () => {
    const a = await freshApi();
    const b1 = await a.addBook(input("One", { tags: ["x"], format: "ebook" }));
    const b2 = await a.addBook(input("Two"));
    await a.trashBook(b2.id);
    const l = sampleLayout();
    await a.saveLayout(l);
    const [c1] = (await a.listCopies()).filter((c) => c.bookUid === b1.uid);
    await a.updateCopy(c1.uid, place(l, "case3", 1, 0, "top shelf"));
    await a.addCopy(b1.uid);
    await a.setLibrarianMode(true);

    const text = await a.exportBackupText();
    const b = await freshApi();
    const s = await b.importBackupText(text, "merge");
    expect(s).toMatchObject({ booksAdded: 2, copiesAdded: 3, templatesAdded: 2, floorsAdded: 1, clearedLocations: 0 });
    expect((await b.listBooks(false)).map((x) => x.title)).toEqual(["One"]);
    expect((await b.listBooks(true)).map((x) => x.title)).toEqual(["Two"]);
    expect(await b.getLayout()).toEqual(l);
    expect(await b.listCopies()).toEqual(await a.listCopies());
    expect(await b.getLibrarianMode()).toBe(false);
  });

  it("merge only adds, and importing twice changes nothing", async () => {
    const api = await freshApi();
    await api.importBackupText(FIXTURE, "replace");
    const [book] = await api.listBooks(false);
    await api.updateBook(book.id, input("Edited title"));
    const before = withoutTime(JSON.parse(await api.exportBackupText()));
    const s = await api.importBackupText(FIXTURE, "merge");
    expect(s).toMatchObject({ booksAdded: 0, booksSkipped: 2, copiesAdded: 0, templatesAdded: 0, floorsAdded: 0 });
    expect(withoutTime(JSON.parse(await api.exportBackupText()))).toEqual(before);
    expect((await api.listBooks(false))[0].title).toBe("Edited title");
  });

  it("replace swaps the whole library", async () => {
    const api = await freshApi();
    await api.addBook(input("Will vanish"));
    await api.saveLayout(sampleLayout());
    await api.importBackupText(FIXTURE, "replace");
    expect((await api.listBooks(false)).map((b) => b.title)).toEqual(["Meditations"]);
    expect((await api.getLayout()).templates.map((t) => t.id)).toEqual(["tpl-1"]);
    expect(await api.listCopies()).toHaveLength(3);
  });

  it("places that the layout lacks are cleared on import", async () => {
    const f = fixture();
    f.floors[0].items[0].templateId = "missing";
    const api = await freshApi();
    const s = await api.importBackupText(JSON.stringify(f), "replace");
    expect(s.clearedLocations).toBe(1);
    expect((await api.listCopies()).every((c) => c.bookcaseUid === null)).toBe(true);
  });

  it("previews without changing anything and rejects bad files", async () => {
    const api = await freshApi();
    expect(await api.previewBackup(FIXTURE)).toEqual({ books: 2, copies: 3, templates: 1, floors: 1, newBooks: 2 });
    expect(await api.listBooks(false)).toHaveLength(0);
    await api.importBackupText(FIXTURE, "merge");
    expect((await api.previewBackup(FIXTURE)).newBooks).toBe(0);
    await api.addBook(input("Keep"));
    for (const text of ["hello", "title,author\nA,B", JSON.stringify({ ...fixture(), version: 2 })]) {
      await expect(api.previewBackup(text)).rejects.toThrow();
      await expect(api.importBackupText(text, "replace")).rejects.toThrow();
    }
    expect((await api.listBooks(false)).map((b) => b.title).sort()).toEqual(["Keep", "Meditations"]);
  });
});

describe("web storage: upgrade from version 1", () => {
  it("gives the books of an old database their copies", async () => {
    const f = new IDBFactory();
    await new Promise<void>((resolve, reject) => {
      const r = f.open("mybooksort", 1);
      r.onupgradeneeded = () => {
        const s = r.result.createObjectStore("books", { keyPath: "id", autoIncrement: true });
        s.createIndex("uid", "uid", { unique: true });
        r.result.createObjectStore("meta");
        s.add({ uid: "u1", title: "Old A", author: "x", publisher: "", tags: [], description: "", format: "", createdAt: 5, updatedAt: 6, deletedAt: null });
        s.add({ uid: "u2", title: "Old B", author: "y", publisher: "", tags: [], description: "", format: "", createdAt: 7, updatedAt: 8, deletedAt: 9 });
      };
      r.onsuccess = () => {
        r.result.close();
        resolve();
      };
      r.onerror = () => reject(r.error);
    });
    const api = createWebApi(f);
    const copies = await api.listCopies();
    expect(copies.map((c) => [c.bookUid, c.createdAt, c.updatedAt])).toEqual([["u1", 5, 6], ["u2", 7, 8]]);
    expect((await api.listBooks(false)).map((b) => b.title)).toEqual(["Old A"]);
    expect(await api.getLayout()).toEqual({ templates: [], floors: [] });
  });
});
