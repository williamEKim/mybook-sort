// `#loc:` tags: a place written as a tag, so a CSV (for example one an AI made from a photo of a shelf) can say where
// each book stands. Form:  loc:<floor>/<bookcase>/<tier>-<cell>   e.g.  loc:1F/Living_room/3-1
//  - floor and bookcase are the names in the layout with every space (or "/" or ",") written as "_"; matching ignores case;
//  - a bookcase without a name is called case1, case2, ... (its number among the bookcases of its floor);
//  - tier and cell are the numbers shown in the app ("Tier 3, cell 1").
// A tag that matches the layout places the book and is removed; one that does not is kept (hidden) so it can still be
// applied when the layout is made or fixed.

import { labelsOf } from "./bookcase/model";
import { listBookcases } from "./places";
import type { Book, BookCopy, BookInput, CopyInput, Layout } from "./types";

export const isLocTag = (tag: string): boolean => /^loc:/i.test(tag);

/** One layout name as it is written inside a tag. */
export const locToken = (name: string): string => name.trim().replace(/[\s/,]+/g, "_");

const same = (a: string, b: string) => locToken(a).toLowerCase() === locToken(b).toLowerCase();

export interface LocCase {
  bookcaseUid: string;
  floorName: string;
  caseName: string;
  /** Tiers top first, each with the number people see and how many cells it has. */
  tiers: { tier: number; cells: number }[];
  cellIds: Map<string, string>; // "tier-cell" -> cell id
}

/** The bookcases that can hold books, with the names a `#loc:` tag uses. */
export function locCases(layout: Layout): LocCase[] {
  const perFloor = new Map<string, number>();
  return listBookcases(layout).map((b) => {
    const n = (perFloor.get(b.floorId) ?? 0) + 1;
    perFloor.set(b.floorId, n);
    const labels = labelsOf(b.template);
    const cellIds = new Map<string, string>();
    for (const l of labels) for (const c of l.cells) cellIds.set(`${l.tier}-${c.cell}`, c.id);
    return {
      bookcaseUid: b.uid,
      floorName: b.floorName,
      caseName: b.label.trim() || `case${n}`,
      tiers: labels.map((l) => ({ tier: l.tier, cells: l.cells.length })),
      cellIds,
    };
  });
}

export function parseLocTag(tag: string): { floor: string; bookcase: string; tier: number; cell: number } | null {
  const m = /^loc:([^/]+)\/([^/]+)\/(\d+)-(\d+)$/i.exec(tag.trim());
  return m ? { floor: m[1], bookcase: m[2], tier: Number(m[3]), cell: Number(m[4]) } : null;
}

/** The place a tag names, or null when the layout has no such place. */
export function resolveLocTag(layout: Layout, tag: string): { bookcaseUid: string; cellUid: string } | null {
  const ref = parseLocTag(tag);
  if (!ref) return null;
  const hit = locCases(layout).find((c) => same(c.floorName, ref.floor) && same(c.caseName, ref.bookcase) && c.cellIds.has(`${ref.tier}-${ref.cell}`));
  return hit ? { bookcaseUid: hit.bookcaseUid, cellUid: hit.cellIds.get(`${ref.tier}-${ref.cell}`)! } : null;
}

/** The layout as plain text for an AI prompt: one line per bookcase with the exact tag prefix and its tiers and cells. */
export function layoutForPrompt(layout: Layout, words: { tier: string; cell: string; cells: string }): string {
  return locCases(layout)
    .map((c) => {
      const tiers = c.tiers.map((x) => `${words.tier} ${x.tier}: ${x.cells} ${words.cells}`).join(", ");
      return `- loc:${locToken(c.floorName)}/${locToken(c.caseName)}/<${words.tier}>-<${words.cell}>  (${tiers})`;
    })
    .join("\n");
}

export interface LocDeps {
  books: readonly Book[];
  copies: readonly BookCopy[];
  layout: Layout;
  updateCopy(uid: string, input: CopyInput): Promise<unknown>;
  updateBook(id: number, input: BookInput): Promise<unknown>;
}

export interface LocResult {
  /** Books put on their shelf by a tag. */
  placed: number;
  /** Books whose tags were dropped because they already have a place. */
  cleared: number;
  /** Books still carrying a tag the layout cannot place. */
  left: number;
}

const inputOf = (b: Book, tags: string[]): BookInput => ({ title: b.title, author: b.author, publisher: b.publisher, tags, description: b.description, format: b.format });

/**
 * Applies the `#loc:` tags of live books: an unplaced book whose tag matches the layout gets its first copy put there;
 * a book that already has a place just loses the tag (it would be out of date). Unmatched tags stay.
 */
export async function applyLocTags(d: LocDeps): Promise<LocResult> {
  const out: LocResult = { placed: 0, cleared: 0, left: 0 };
  for (const b of d.books) {
    if (b.deletedAt !== null || !b.tags.some(isLocTag)) continue;
    const mine = d.copies.filter((c) => c.bookUid === b.uid);
    const keep = b.tags.filter((t) => !isLocTag(t));
    if (mine.some((c) => c.cellUid)) {
      await d.updateBook(b.id, inputOf(b, keep));
      out.cleared++;
      continue;
    }
    const target = b.tags.filter(isLocTag).map((t) => resolveLocTag(d.layout, t)).find((r) => r !== null) ?? null;
    const copy = mine[0];
    if (target && copy) {
      await d.updateCopy(copy.uid, { bookcaseUid: target.bookcaseUid, cellUid: target.cellUid, note: copy.note });
      await d.updateBook(b.id, inputOf(b, keep));
      out.placed++;
    } else out.left++;
  }
  return out;
}
