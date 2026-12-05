// Generated covers (docs/design.md 2, 4.2): each book gets one of six pastel pairs, picked by hashing its uid.
// The uid survives backup restore and CSV merge/overwrite, so the colour does too; the numeric id does not.

export const COVER_TONES = ["sky", "peach", "sage", "lavender", "butter", "rose"] as const;
export type CoverTone = (typeof COVER_TONES)[number];

/** 32-bit FNV-1a over UTF-16 code units. Small, stable and spreads short ids well enough for six buckets. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The cover pair of a book. A book without a uid (should not happen) falls back to `fallbackKey`, e.g. title + author. */
export function coverTone(uid: string, fallbackKey = ""): CoverTone {
  return COVER_TONES[fnv1a(uid || fallbackKey) % COVER_TONES.length];
}
