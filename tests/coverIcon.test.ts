import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COVER_TONES, fnv1a } from "../src/cover";
import { COVER_GENRES, DEFAULT_COVER_ICON, coverGenre, coverIcon, normalizeTag } from "../src/coverIcon";

const sprite = readFileSync(new URL("../assets/cover-icons.svg", import.meta.url), "utf8");
const spriteIds = [...sprite.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]);
const iconList = JSON.parse(readFileSync(new URL("../assets/cover-icons.json", import.meta.url), "utf8")) as { id: string }[];

const book = (tags: string[], title = "Untitled", author = "", uid = "u1") => ({ uid, title, author, tags });
const genreOf = (name: string) => COVER_GENRES.find((g) => g.name === name)!;

describe("normalizeTag", () => {
  it("lower-cases and drops # and every space", () => {
    expect(normalizeTag("#Philosophy")).toBe("philosophy");
    expect(normalizeTag(" 철 학 ")).toBe("철학");
    expect(normalizeTag("#Machine Learning")).toBe("machinelearning");
    expect(normalizeTag("##AI\t")).toBe("ai");
  });
});

describe("coverGenre by tag", () => {
  it("takes the first tag that names a genre, in tag order", () => {
    expect(coverGenre(book(["읽는중", "소설", "철학"]))?.name).toBe("fiction");
    expect(coverGenre(book(["철학", "소설"]))?.name).toBe("philosophy");
  });

  it("matches Korean and English aliases the same way", () => {
    expect(coverGenre(book(["#Philosophy"]))).toBe(genreOf("philosophy"));
    expect(coverGenre(book(["철학"]))).toBe(genreOf("philosophy"));
    expect(coverGenre(book(["Machine Learning"]))).toBe(genreOf("ai"));
  });

  it("ignores hidden tags", () => {
    expect(coverGenre(book(["status:pinned", "loc:1F/case1/1-1", "역사"]))?.name).toBe("history");
    expect(coverGenre(book(["status:philosophy", "loc:paper"]))).toBeNull();
  });
});

describe("coverGenre by keyword", () => {
  it("falls back to title and author keywords when no tag maps", () => {
    expect(coverGenre(book(["sample"], "파이썬 코딩 도장"))?.name).toBe("programming");
    expect(coverGenre(book([], "Beyond Good and Evil", "Friedrich Nietzsche"))?.name).toBe("philosophy");
  });

  it("always prefers a tag over a keyword", () => {
    expect(coverGenre(book(["여행"], "니체의 철학"))?.name).toBe("travel");
  });

  it("matches Latin keywords as whole words only", () => {
    expect(coverGenre(book([], "A Fresh Start"))).toBeNull();
    expect(coverGenre(book([], "The Art of War"))?.name).toBe("art");
  });

  it("checks ai keywords before programming ones", () => {
    expect(coverIcon(book([], "Deep Learning with Python"))).toBe("cover-network");
  });

  it("does not read design as art", () => {
    expect(coverIcon(book([], "Domain-Driven Design", "Eric Evans"))).toBe(DEFAULT_COVER_ICON);
    expect(coverIcon(book(["programming"], "Domain-Driven Design", "Eric Evans"))).toBe("cover-code");
    expect(coverIcon(book(["programming"], "Deep Learning with Python"))).toBe("cover-code");
  });

  it("gives the default icon when nothing matches", () => {
    expect(coverGenre(book(["sample"], "Untitled"))).toBeNull();
    expect(coverIcon(book(["sample"], "Untitled"))).toBe(DEFAULT_COVER_ICON);
  });
});

describe("coverIcon pick", () => {
  it("returns the only icon of a one-icon genre", () => {
    expect(coverIcon(book(["소설"]))).toBe("cover-quill");
  });

  it("picks by the uid hash, divided by the colour count first (fixed vector)", () => {
    const h = fnv1a("a");
    expect(coverIcon(book(["철학"], "x", "", "a"))).toBe(genreOf("philosophy").icons[Math.floor(h / COVER_TONES.length) % 3]);
    expect(coverIcon(book(["철학"], "x", "", "a"))).toBe("cover-column");
    expect(coverIcon(book(["과학"], "x", "", "a"))).toBe("cover-flask");
  });

  it("is the same for the same book every time, whatever the title", () => {
    const first = coverIcon(book(["철학"], "One", "", "3f2a9c0e8b7d4e1fa6c5b4d3e2f1a0b9"));
    for (let i = 0; i < 5; i++) expect(coverIcon(book(["철학"], `Title ${i}`, "", "3f2a9c0e8b7d4e1fa6c5b4d3e2f1a0b9"))).toBe(first);
  });

  it("uses title + author when the uid is empty, like the cover colour", () => {
    const h = fnv1a("Meditations\u0000Marcus Aurelius");
    expect(coverIcon(book(["철학"], "Meditations", "Marcus Aurelius", ""))).toBe(genreOf("philosophy").icons[Math.floor(h / 6) % 3]);
  });

  it("uses every icon of a genre across books", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) seen.add(coverIcon(book(["철학"], "x", "", `book-${i}`)));
    expect(seen).toEqual(new Set(genreOf("philosophy").icons));
  });
});

describe("coverGenres.json", () => {
  const allIcons = COVER_GENRES.flatMap((g) => g.icons);

  it("has the 22 genres of docs/design.md 5", () => {
    expect(COVER_GENRES.length).toBe(22);
  });

  it("points only at symbols that exist in the sprite", () => {
    expect(spriteIds.length).toBe(33);
    for (const id of [...allIcons, DEFAULT_COVER_ICON]) expect(spriteIds).toContain(id);
  });

  it("agrees with the icon list, and maps every icon except the default", () => {
    expect(new Set(iconList.map((i) => i.id))).toEqual(new Set(spriteIds));
    expect(new Set([...allIcons, DEFAULT_COVER_ICON])).toEqual(new Set(spriteIds));
    expect(allIcons).not.toContain(DEFAULT_COVER_ICON);
  });

  it("has no empty genre and no icon in two places", () => {
    for (const g of COVER_GENRES) {
      expect(g.name).not.toBe("");
      expect(g.icons.length).toBeGreaterThan(0);
      expect(g.tags.length).toBeGreaterThan(0);
      expect(g.keywords.length).toBeGreaterThan(0);
    }
    expect(new Set(allIcons).size).toBe(allIcons.length);
    expect(new Set(COVER_GENRES.map((g) => g.name)).size).toBe(COVER_GENRES.length);
  });

  it("stores tag aliases already normalized, each in one genre only", () => {
    const aliases = COVER_GENRES.flatMap((g) => g.tags);
    for (const a of aliases) expect(normalizeTag(a)).toBe(a);
    expect(aliases.filter((a, i) => aliases.indexOf(a) !== i)).toEqual([]);
  });

  it("keeps keywords lower case, unique and long enough not to match by accident", () => {
    const keywords = COVER_GENRES.flatMap((g) => g.keywords);
    for (const k of keywords) {
      expect(k).toBe(k.toLowerCase().trim());
      expect([...k].length).toBeGreaterThanOrEqual(2);
      if (/^[\x00-\x7f]+$/.test(k)) expect(k).toMatch(/^[a-z][a-z -]*[a-z]$/);
    }
    expect(keywords.filter((k, i) => keywords.indexOf(k) !== i)).toEqual([]);
  });
});
