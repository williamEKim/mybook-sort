import { describe, expect, it } from "vitest";
import { COVER_TONES, coverTone, fnv1a } from "../src/cover";

describe("fnv1a", () => {
  it("matches the published 32-bit FNV-1a vectors", () => {
    expect(fnv1a("")).toBe(0x811c9dc5);
    expect(fnv1a("a")).toBe(0xe40c292c);
    expect(fnv1a("foobar")).toBe(0xbf9cf968);
  });
});

describe("coverTone", () => {
  it("picks the pair from the hash (changing the hash would recolour every book)", () => {
    expect(coverTone("a")).toBe(COVER_TONES[0xe40c292c % 6]);
    expect(coverTone("foobar")).toBe(COVER_TONES[0xbf9cf968 % 6]);
  });

  it("is the same for the same uid every time", () => {
    const uid = "3f2a9c0e8b7d4e1fa6c5b4d3e2f1a0b9";
    const first = coverTone(uid);
    for (let i = 0; i < 5; i++) expect(coverTone(uid)).toBe(first);
  });

  it("is always one of the six pairs, and all six are used", () => {
    const seen = new Map<string, number>();
    for (let i = 0; i < 600; i++) {
      const uid = fnv1a(`book-${i}`).toString(16).padStart(8, "0") + i.toString(16);
      const tone = coverTone(uid);
      expect(COVER_TONES).toContain(tone);
      seen.set(tone, (seen.get(tone) ?? 0) + 1);
    }
    expect(seen.size).toBe(6);
    for (const n of seen.values()) expect(n).toBeGreaterThan(50); // 100 each on average
  });

  it("falls back to the given key when the uid is empty", () => {
    expect(coverTone("", "foobar")).toBe(coverTone("foobar"));
    expect(coverTone("a", "foobar")).toBe(coverTone("a"));
  });

  it("is one fixed pair when both are empty", () => {
    expect(coverTone("")).toBe(COVER_TONES[0x811c9dc5 % 6]);
    expect(coverTone("", "")).toBe(coverTone(""));
  });
});
