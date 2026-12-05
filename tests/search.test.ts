import { describe, expect, it } from "vitest";
import { editDistance, normalize, normalizeFormat, parseQuery, placeDisplaySnippet, placeSnippet, search, snippet } from "../src/search";
import type { Book } from "../src/types";

let nextId = 1;
function book(p: Partial<Book> & { title: string; author: string }): Book {
  return {
    id: nextId++,
    uid: `uid${nextId}`,
    publisher: "",
    tags: [],
    description: "",
    format: "",
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    ...p,
  };
}

const slice = (s: string, r: [number, number]) => s.slice(r[0], r[1]);

describe("normalize", () => {
  it("is case- and accent-insensitive and maps indices back to the original", () => {
    const n = normalize("Café Ünïcode");
    expect(n.norm).toBe("cafe unicode");
    expect(n.norm.length).toBe(n.starts.length);
    expect(slice("Café Ünïcode", [n.starts[0], n.ends[3]])).toBe("Café");
  });

  it("handles surrogate pairs", () => {
    const text = "📚 Books";
    const hit = search([book({ title: text, author: "x" })], "books")[0];
    expect(slice(text, hit.ranges.title![0])).toBe("Books");
  });

  it("keeps Hangul syllables intact", () => {
    expect(normalize("한강").norm).toBe("한강");
  });
});

describe("editDistance", () => {
  it("counts insertions, substitutions and transpositions", () => {
    expect(editDistance("kitten", "sitten")).toBe(1);
    expect(editDistance("form", "from")).toBe(1);
    expect(editDistance("abc", "")).toBe(3);
  });
});

describe("parseQuery", () => {
  it("parses operators, phrases, tags and exclusions", () => {
    const p = parseQuery('author:Kim "deep work" #phil -draft fmt:e-book');
    expect(p.terms.map((t) => [t.q, t.field, t.mode])).toEqual([
      ["kim", "author", "any"],
      ["deep work", "any", "any"],
      ["phil", "tags", "prefix"],
    ]);
    expect(p.excluded.map((t) => t.q)).toEqual(["draft"]);
    expect(p.formats).toEqual(["ebook"]);
  });

  it("treats unknown operators as plain text and survives stray quotes", () => {
    expect(parseQuery("c++:primer").terms[0].q).toBe("c++:primer");
    expect(parseQuery('"unclosed').terms[0].q).toBe("unclosed");
    expect(parseQuery("   ").terms).toEqual([]);
  });

  it("accepts Korean operator names", () => {
    const p = parseQuery("저자:한강 태그:소설");
    expect(p.terms.map((t) => t.field)).toEqual(["author", "tags"]);
  });
});

describe("search", () => {
  const books = [
    book({ title: "Meditations", author: "Marcus Aurelius", publisher: "Penguin", tags: ["philosophy", "stoic"], format: "ebook", description: "Personal writings of a Roman emperor." }),
    book({ title: "Crime and Punishment", author: "Fyodor Dostoevsky", tags: ["novel", "classic"], format: "physical" }),
    book({ title: "Deep Work", author: "Cal Newport", tags: ["productivity"], format: "edoc", description: "Rules for focused success; mentions stoic habits." }),
    book({ title: "채식주의자", author: "한강", tags: ["소설"], format: "physical", description: "한국 현대 소설" }),
    book({ title: "Café Society", author: "Jean Renoir", tags: [] }),
  ];

  it("returns everything in original order for an empty query", () => {
    expect(search(books, "").map((h) => h.book)).toEqual(books);
    expect(search(books, "  ").length).toBe(books.length);
  });

  it("matches across fields with AND semantics and reports highlight ranges", () => {
    const hits = search(books, "marcus penguin");
    expect(hits.length).toBe(1);
    const h = hits[0];
    expect(slice(h.book.author, h.ranges.author![0])).toBe("Marcus");
    expect(slice(h.book.publisher, h.ranges.publisher![0])).toBe("Penguin");
    expect(h.matched).toEqual(["author", "publisher"]);
    expect(search(books, "marcus dostoevsky")).toEqual([]);
  });

  it("ranks title matches above description-only matches", () => {
    const hits = search(books, "stoic");
    expect(hits.map((h) => h.book.title)).toEqual(["Meditations", "Deep Work"]);
    expect(hits[0].matched).toContain("tags");
    expect(hits[1].matched).toEqual(["description"]);
  });

  it("prefers word-start matches over mid-word matches", () => {
    const bs = [book({ title: "Newsletters weekly", author: "a" }), book({ title: "Letters from a Stoic", author: "b" })];
    expect(search(bs, "letters").map((h) => h.book.title)).toEqual(["Letters from a Stoic", "Newsletters weekly"]);
  });

  it("is accent-insensitive", () => {
    const h = search(books, "cafe")[0];
    expect(slice(h.book.title, h.ranges.title![0])).toBe("Café");
  });

  it("tolerates typos in long words but not short ones", () => {
    expect(search(books, "dostoevski").map((h) => h.book.author)).toEqual(["Fyodor Dostoevsky"]);
    expect(search(books, "medtiations").length).toBe(1); // transposition
    expect(search(books, "crm").length).toBe(0); // too short for fuzzy
    expect(search(books, '"dostoevski"').length).toBe(0); // quoted = exact
  });

  it("supports field operators", () => {
    expect(search(books, "author:newport").map((h) => h.book.title)).toEqual(["Deep Work"]);
    expect(search(books, "title:stoic").length).toBe(0);
    expect(search(books, "pub:penguin").length).toBe(1);
  });

  it("matches tags by prefix with #tag and highlights the chip", () => {
    const hits = search(books, "#phil");
    expect(hits.length).toBe(1);
    expect(hits[0].tagRanges[0]).toEqual([[0, 4]]);
    expect(search(books, "#sophy").length).toBe(0); // prefix only
  });

  it("filters by format via operator and via option", () => {
    expect(search(books, "fmt:ebook").map((h) => h.book.title)).toEqual(["Meditations"]);
    expect(search(books, "", { format: "physical" }).length).toBe(2);
    expect(search(books, "fmt:physical", { format: "ebook" }).length).toBe(0);
  });

  it("excludes with -term", () => {
    expect(search(books, "-stoic").map((h) => h.book.title)).not.toContain("Meditations");
    expect(search(books, "work -deep").length).toBe(0);
  });

  it("matches phrases literally", () => {
    expect(search(books, '"crime and"').length).toBe(1);
    expect(search(books, '"and crime"').length).toBe(0);
  });

  it("supports Korean text, initial-consonant search and Korean operators", () => {
    expect(search(books, "한강")[0].book.author).toBe("한강");
    const cho = search(books, "ㅎㄱ");
    expect(cho.length).toBe(1);
    expect(slice(cho[0].book.author, cho[0].ranges.author![0])).toBe("한강");
    expect(search(books, "저자:한강").length).toBe(1);
    expect(search(books, "#소").length).toBe(1);
    expect(search(books, "채식주의").length).toBe(1);
  });
});

describe("normalizeFormat", () => {
  it("accepts loose spellings", () => {
    expect(normalizeFormat("E-Book")).toBe("ebook");
    expect(normalizeFormat("Physical Book")).toBe("physical");
    expect(normalizeFormat("pdf")).toBe("edoc");
    expect(normalizeFormat("???")).toBe("");
  });
});

describe("snippet", () => {
  it("leaves short text alone", () => {
    expect(snippet("short", [[0, 2]])).toEqual({ text: "short", ranges: [[0, 2]] });
  });

  it("centres long text on the first match and keeps ranges aligned", () => {
    const text = "lorem ipsum ".repeat(40) + "NEEDLE" + " dolor sit".repeat(40);
    const start = text.indexOf("NEEDLE");
    const s = snippet(text, [[start, start + 6]], 120);
    expect(s.text.length).toBeLessThanOrEqual(122);
    expect(s.text.startsWith("…")).toBe(true);
    expect(s.text.endsWith("…")).toBe(true);
    expect(slice(s.text, s.ranges[0])).toBe("NEEDLE");
  });

  it("takes the start of long text when nothing matched", () => {
    const s = snippet("x".repeat(500), [], 100);
    expect(s.text).toBe("x".repeat(100) + "…");
  });
});

describe("loc: operator", () => {
  const mk = (id: number, title: string): Book => ({ id, uid: `u${id}`, title, author: "A", publisher: "", tags: [], description: "", format: "", createdAt: 0, updatedAt: 0, deletedAt: null });
  const books = [mk(1, "Alpha"), mk(2, "Beta"), mk(3, "Gamma")];
  const where: Record<string, string[]> = {
    u1: ["1F · Living room · tier 3 cell 1 · 3단 1번 칸"],
    u2: ["2F · Bedroom · tier 1 cell 2 · 1단 2번 칸 · back row"],
  };
  const places = (b: Book) => where[b.uid] ?? [];
  const ids = (q: string) => search(books, q, { places }).map((h) => h.book.id);

  it("matches floor, bookcase, tier and note at word starts", () => {
    expect(ids("loc:1F")).toEqual([1]);
    expect(ids("loc:bed")).toEqual([2]);
    expect(ids("loc:3단")).toEqual([1]);
    expect(ids("위치:back")).toEqual([2]);
    expect(ids('loc:"living room"')).toEqual([1]);
  });
  it("does not match inside a word", () => {
    expect(ids("loc:F")).toEqual([]);
  });
  it("combines with words and negation", () => {
    expect(ids("alpha loc:1F")).toEqual([1]);
    expect(ids("beta loc:1F")).toEqual([]);
    expect(ids("-loc:1F")).toEqual([2, 3]);
  });
  it("loc:none finds books without a place, -loc:none the placed ones", () => {
    expect(ids("loc:none")).toEqual([3]);
    expect(ids("-loc:none")).toEqual([1, 2]);
  });
  it("finds nothing when no places are supplied", () => {
    expect(search(books, "loc:1F").length).toBe(0);
  });
});

describe("spacing-insensitive matching", () => {
  it("finds a title typed without or with extra spaces", () => {
    const b = [book({ title: "해리 포터와 마법사의 돌", author: "J.K. 롤링" }), book({ title: "Dune", author: "Frank Herbert" })];
    expect(search(b, "해리포터").map((h) => h.book.title)).toEqual(["해리 포터와 마법사의 돌"]);
    expect(search([book({ title: "해리포터", author: "롤링" })], "해리 포터")).toHaveLength(1);
    expect(search(b, "frankherbert")).toHaveLength(1);
  });

  it("ranks exact matches above loose ones", () => {
    const loose = book({ title: "해리 포터", author: "A" });
    const exact = book({ title: "해리포터", author: "B" });
    expect(search([loose, exact], "해리포터")[0].book).toBe(exact);
  });
});

describe("placeSnippet", () => {
  const places = ["2층 · 소설 책장 · 3-1", "1층 · Reading Room · 2-4"];

  it("names the place a loc: word matched, with the match highlighted", () => {
    const sn = placeSnippet(places, parseQuery("loc:reading").locs);
    expect(sn?.text).toBe("1층 · Reading Room · 2-4");
    const [s, e] = sn!.ranges[0];
    expect(sn!.text.slice(s, e)).toBe("Reading");
    const ko = placeSnippet(places, parseQuery("loc:소설").locs);
    expect(ko?.text).toBe(places[0]);
    expect(ko!.text.slice(...ko!.ranges[0])).toBe("소설");
  });

  it("names the place of a pinned book found by loc:책장 (iPhone report, placeSearchText format)", () => {
    const where = "1F · 책장 1 · tier 3 cell 1 · 3단 1번 칸";
    const meditations = book({ title: "Meditations", author: "Marcus Aurelius", tags: ["status:pinned"] });
    const other = book({ title: "Other", author: "X" });
    const places = (b: Book) => (b === meditations ? [where] : []);
    const hits = search([meditations, other], "loc:책장", { places });
    expect(hits.map((x) => x.book.title)).toEqual(["Meditations"]);
    const sn = placeSnippet(places(hits[0].book), parseQuery("loc:책장").locs);
    expect(sn?.text).toBe(where);
    expect(where.slice(...sn!.ranges[0])).toBe("책장");
  });

  it("is null without a place operator, for loc:none, or when nothing matches", () => {
    expect(placeSnippet(places, parseQuery("reading").locs)).toBeNull();
    expect(placeSnippet(places, parseQuery("loc:none").locs)).toBeNull();
    expect(placeSnippet(places, parseQuery("loc:eading").locs)).toBeNull(); // not at a word start, as in search
    expect(placeSnippet([], parseQuery("loc:reading").locs)).toBeNull();
  });
});

describe("placeDisplaySnippet", () => {
  // placeSearchText of one copy, and placeText of the same copy in each UI language
  const search = "1F · 책장 1 · tier 3 cell 1 · 3단 1번 칸";
  const ko = "1F · 책장 1 · 3단 1번 칸";
  const en = "1F · 책장 1 · Tier 3, cell 1";
  const marked = (sn: { text: string; ranges: [number, number][] } | null) => sn!.ranges.map((r) => sn!.text.slice(...r));
  const run = (display: string, q: string) => placeDisplaySnippet([{ search, display }], parseQuery(q).locs);

  it("shows the Korean place line, not the search text, with Korean matches highlighted", () => {
    expect(run(ko, "loc:책장")?.text).toBe(ko);
    expect(marked(run(ko, "loc:책장"))).toEqual(["책장"]);
    expect(marked(run(ko, "loc:3단"))).toEqual(["3단"]);
  });

  it("shows the Korean place line without highlight when only the English alias matched", () => {
    expect(run(ko, "loc:tier")).toEqual({ text: ko, ranges: [] });
    expect(run(ko, "loc:cell")).toEqual({ text: ko, ranges: [] });
  });

  it("shows the English place line, with English matches highlighted", () => {
    expect(run(en, "loc:tier")?.text).toBe(en);
    expect(marked(run(en, "loc:tier"))).toEqual(["Tier"]);
    expect(marked(run(en, "loc:cell"))).toEqual(["cell"]);
    expect(marked(run(en, "loc:책장"))).toEqual(["책장"]);
  });

  it("shows the English place line without highlight when only the Korean alias matched", () => {
    expect(run(en, "loc:3단")).toEqual({ text: en, ranges: [] });
  });

  it("uses the first copy that matched and skips copies with no place in the layout", () => {
    const places = [
      { search: "2F · 서재 · tier 1 cell 1 · 1단 1번 칸", display: "2F · 서재 · 1단 1번 칸" },
      { search: "borrowed", display: null },
      { search, display: ko },
    ];
    expect(placeDisplaySnippet(places, parseQuery("loc:책장").locs)?.text).toBe(ko);
    expect(placeDisplaySnippet(places, parseQuery("loc:borrowed").locs)).toBeNull();
  });

  it("is null without a place operator or when nothing matches", () => {
    expect(run(ko, "책장")).toBeNull();
    expect(run(ko, "loc:거실")).toBeNull();
  });
});
