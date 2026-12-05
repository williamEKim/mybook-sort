import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "../src/csv";
import { canonicalFormat, cleanInput, csvSafe, csvUnsafe, exportCsvText, normalizeTags, planImport } from "../src/library";
import type { Api } from "../src/api";
import { createWebApi } from "../src/webdb";
import type { Book, BookInput } from "../src/types";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const expected = (name: string) =>
  JSON.parse(fixture(name)) as { added: number; skipped: number; books: Pick<Book, "title" | "author" | "publisher" | "tags" | "description" | "format">[] };

const fields = (b: Book) => ({ title: b.title, author: b.author, publisher: b.publisher, tags: b.tags, description: b.description, format: b.format });
const byTitle = (a: { title: string }, b: { title: string }) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
const input = (title: string, author: string, extra: Partial<BookInput> = {}): BookInput => ({ title, author, publisher: "", tags: [], description: "", format: "", ...extra });
const freshApi = (): Api => createWebApi(new IDBFactory());

describe("csv reader/writer", () => {
  it("handles quotes, embedded newlines, CRLF/CR and blank lines", () => {
    expect(parseCsv('a,"b,c","d ""e"""\r\n\r\nx,"y\nz"\r1,2')).toEqual([["a", "b,c", 'd "e"'], ["x", "y\nz"], ["1", "2"]]);
  });
  it("keeps a quoted empty record and a trailing record without newline", () => {
    expect(parseCsv('""\nlast')).toEqual([[""], ["last"]]);
  });
  it("only treats a quote as special at the start of a field", () => {
    expect(parseCsv('ab"c,d')).toEqual([['ab"c', "d"]]);
  });
  it("round-trips awkward values", () => {
    const rows = [["a,b", 'q"q', "line1\nline2", "", "한글"], ["", "", "", "", ""]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
});

describe("record rules (same as the Rust core)", () => {
  it("normalises tags", () => {
    expect(normalizeTags(["#Rust", " rust ", "deep  learning", "", "##x"])).toEqual(["Rust", "deep-learning", "x"]);
  });
  it("normalises format spellings", () => {
    expect(canonicalFormat(" E-Book ")).toBe("ebook");
    expect(canonicalFormat("종이책")).toBe("physical");
    expect(canonicalFormat("PDF")).toBe("edoc");
    expect(canonicalFormat("nonsense")).toBe("");
  });
  it("validates title and author", () => {
    expect(() => cleanInput(input(" ", "a"))).toThrow("title is required");
    expect(cleanInput(input("t", " ")).author).toBe("");
    expect(cleanInput(input("t", "N/A")).author).toBe("");
  });
  it("guards formula cells and undoes it", () => {
    expect(csvSafe("=1+1")).toBe("'=1+1");
    expect(csvSafe("plain")).toBe("plain");
    expect(csvUnsafe("'=1+1")).toBe("=1+1");
    expect(csvUnsafe("'quoted")).toBe("'quoted");
  });
});

describe("shared CSV fixtures (also run by the Rust core tests)", () => {
  for (const name of ["import-basic", "import-korean-headers"]) {
    it(`${name}.csv imports to the expected records`, () => {
      const exp = expected(`${name}.expected.json`);
      const plan = planImport(fixture(`${name}.csv`), [], "skip");
      expect(plan.adds.length).toBe(exp.added);
      expect(plan.ignored).toBe(exp.skipped);
      expect([...plan.adds].sort(byTitle)).toEqual(exp.books);
    });
  }
  it("writes exactly the bytes the Rust export writes (export-golden.csv)", () => {
    const books = expected("import-basic.expected.json").books.map(
      (b, i): Book => ({ ...b, id: i + 1, uid: `u${i}`, createdAt: 0, updatedAt: 0, deletedAt: null }),
    );
    expect(exportCsvText(books)).toBe(fixture("export-golden.csv"));
  });
  it("imports the Rust export back to the same records", () => {
    const plan = planImport(fixture("export-golden.csv"), [], "skip");
    expect([...plan.adds].sort(byTitle)).toEqual(expected("import-basic.expected.json").books);
    expect(plan.ignored).toBe(0);
  });
  it("rejects a file without title and author columns", () => {
    expect(() => planImport(fixture("import-missing-columns.csv"), [], "skip")).toThrow("CSV needs at least 'title' and 'author' columns");
  });
});

describe("sample books (src/sample/sample-books.csv, also run by the Rust core tests)", () => {
  const sample = readFileSync(new URL("../src/sample/sample-books.csv", import.meta.url), "utf8");
  const exp = expected("sample-books.expected.json");

  it("imports to the expected records", () => {
    const plan = planImport(sample, [], "skip");
    expect(plan.adds.length).toBe(exp.added);
    expect(plan.ignored).toBe(exp.skipped);
    expect([...plan.adds].sort(byTitle)).toEqual(exp.books);
  });
  it("tags every book 'sample' and covers every format and both languages", () => {
    const { adds } = planImport(sample, [], "skip");
    expect(adds.every((b) => b.tags.includes("sample"))).toBe(true);
    expect(new Set(adds.map((b) => b.format))).toEqual(new Set(["physical", "ebook", "edoc"]));
    expect(adds.some((b) => /[가-힣]/.test(b.title))).toBe(true);
    expect(adds.some((b) => /^[A-Za-z]/.test(b.title))).toBe(true);
    expect(adds.some((b) => b.tags.some((x) => x.startsWith("loc:")))).toBe(false);
  });
  it("adds nothing when imported a second time", async () => {
    const api = freshApi();
    expect((await api.importCsvText(sample, "skip")).added).toBe(exp.added);
    expect(await api.importCsvText(sample, "skip")).toEqual({ added: 0, updated: 0, unchanged: 0, skipped: exp.added });
  });
});

describe("import modes (shared fixtures import-update.*)", () => {
  type Fields = Pick<Book, "title" | "author" | "publisher" | "tags" | "description" | "format">;
  const exp = JSON.parse(fixture("import-update.expected.json")) as {
    preview: { new: number; existing: number; ignored: number };
    [mode: string]: unknown;
  } & Record<"skip" | "merge" | "overwrite", { summary: { added: number; updated: number; unchanged: number; skipped: number }; books: Fields[] }>;
  const seedBooks = JSON.parse(fixture("import-update.existing.json")) as Fields[];
  const csv = fixture("import-update.csv");
  const seed = async (api: Api) => {
    for (const b of seedBooks) await api.addBook(b);
  };
  const snapshot = async (api: Api) => (await api.listBooks(false)).map(fields).sort(byTitle);

  it("previews new / existing / ignored rows", async () => {
    const api = freshApi();
    await seed(api);
    expect(await api.previewImportCsv(csv)).toEqual(exp.preview);
    expect(await snapshot(api)).toEqual([...seedBooks].sort(byTitle));
  });

  for (const mode of ["skip", "merge", "overwrite"] as const) {
    it(`${mode} gives the same summary and records as the Rust core`, async () => {
      const api = freshApi();
      await seed(api);
      const sum = await api.importCsvText(csv, mode);
      expect(sum).toEqual(exp[mode].summary);
      expect(await snapshot(api)).toEqual(exp[mode].books);
    });
  }

  it("updates keep id, uid and creation time, and bump the edit time", async () => {
    const api = freshApi();
    const before = await api.addBook(input("Dune", "Frank Herbert", { tags: ["a"] }));
    await new Promise((r) => setTimeout(r, 3));
    await api.importCsvText("title,author,tags\nDune,Frank Herbert,#z\n", "merge");
    const [after] = await api.listBooks(false);
    expect([after.id, after.uid, after.createdAt]).toEqual([before.id, before.uid, before.createdAt]);
    expect(after.updatedAt).toBeGreaterThan(before.updatedAt);
    expect(after.tags).toEqual(["a", "z"]);
  });

  it("ignores trashed records and never erases values with empty cells", async () => {
    const api = freshApi();
    const trashed = await api.addBook(input("Old", "X"));
    await api.trashBook(trashed.id);
    await api.addBook(input("Keep", "Y", { publisher: "P", tags: ["t"], description: "d", format: "ebook" }));
    const sum = await api.importCsvText("title,author,publisher,tags\nOld,X,,#n\nKeep,Y,,\n", "overwrite");
    expect(sum).toEqual({ added: 1, updated: 0, unchanged: 1, skipped: 0 });
    const keep = (await api.listBooks(false)).find((b) => b.title === "Keep")!;
    expect(fields(keep)).toEqual({ title: "Keep", author: "Y", publisher: "P", tags: ["t"], description: "d", format: "ebook" });
  });
});

describe("IndexedDB api", () => {
  it("adds, lists newest-edit first, updates and keeps uid stable", async () => {
    const api = freshApi();
    const a = await api.addBook(input("First", "A", { tags: ["#x", "y"], format: "epub" }));
    await new Promise((r) => setTimeout(r, 3));
    const b = await api.addBook(input("Second", "B"));
    expect(a.id).not.toBe(b.id);
    expect(a.uid).toMatch(/^[0-9a-f]{32}$/);
    expect(a.uid).not.toBe(b.uid);
    expect(a.tags).toEqual(["x", "y"]);
    expect(a.format).toBe("ebook");
    expect((await api.listBooks(false)).map((x) => x.title)).toEqual(["Second", "First"]);
    await new Promise((r) => setTimeout(r, 3));
    const upd = await api.updateBook(a.id, input("First (2nd ed.)", "A"));
    expect(upd.uid).toBe(a.uid);
    expect(upd.createdAt).toBe(a.createdAt);
    expect((await api.listBooks(false)).map((x) => x.title)).toEqual(["First (2nd ed.)", "Second"]);
  });

  it("rejects invalid input and unknown ids", async () => {
    const api = freshApi();
    await expect(api.addBook(input("", "a"))).rejects.toThrow("title is required");
    await expect(api.updateBook(999, input("t", "a"))).rejects.toThrow("record not found");
    await expect(api.trashBook(999)).rejects.toThrow("record not found");
  });

  it("moves records through trash, restore and purge", async () => {
    const api = freshApi();
    const a = await api.addBook(input("A", "x"));
    const b = await api.addBook(input("B", "x"));
    await expect(api.purgeBook(a.id)).rejects.toThrow("record not found"); // live records cannot be purged
    await api.trashBook(a.id);
    await expect(api.trashBook(a.id)).rejects.toThrow("record not found");
    expect((await api.listBooks(false)).map((x) => x.title)).toEqual(["B"]);
    expect((await api.listBooks(true)).map((x) => x.title)).toEqual(["A"]);
    await api.restoreBook(a.id);
    await expect(api.restoreBook(a.id)).rejects.toThrow("record not found");
    await api.trashBook(a.id);
    await api.trashBook(b.id);
    expect(await api.emptyTrash()).toBe(2);
    expect(await api.listBooks(true)).toEqual([]);
    await expect(api.emptyTrash()).resolves.toBe(0);
  });

  it("keeps data across reopening the same browser database", async () => {
    const factory = new IDBFactory();
    const saved = await createWebApi(factory).addBook(input("Persisted", "P"));
    const again = await createWebApi(factory).listBooks(false);
    expect(again.map((b) => b.uid)).toEqual([saved.uid]);
  });

  it("imports the shared fixture, skips duplicates, and round-trips through export", async () => {
    const api = freshApi();
    const exp = expected("import-basic.expected.json");
    expect(await api.importCsvText(fixture("import-basic.csv"), "skip")).toEqual({ added: exp.added, updated: 0, unchanged: 0, skipped: exp.skipped });
    expect((await api.listBooks(false)).map(fields).sort(byTitle)).toEqual(exp.books);
    // importing again adds nothing (every row is now a duplicate or invalid)
    expect(await api.importCsvText(fixture("import-basic.csv"), "skip")).toEqual({ added: 0, updated: 0, unchanged: 0, skipped: exp.added + exp.skipped });

    const text = await api.exportCsvText();
    expect(text.startsWith("﻿")).toBe(true);
    const other = freshApi();
    expect(await other.importCsvText(text, "skip")).toEqual({ added: exp.added, updated: 0, unchanged: 0, skipped: 0 });
    expect((await other.listBooks(false)).map(fields).sort(byTitle)).toEqual(exp.books);
  });

  it("an import that fails leaves the library unchanged", async () => {
    const api = freshApi();
    await api.addBook(input("Keep", "me"));
    await expect(api.importCsvText(fixture("import-missing-columns.csv"), "skip")).rejects.toThrow("CSV needs at least");
    expect((await api.listBooks(false)).map((b) => b.title)).toEqual(["Keep"]);
  });

  it("does not count trashed records as duplicates when importing", async () => {
    const api = freshApi();
    const a = await api.addBook(input("Meditations", "Marcus Aurelius"));
    await api.trashBook(a.id);
    const r = await api.importCsvText(fixture("import-basic.csv"), "skip");
    expect(r.added).toBe(7);
  });
});
