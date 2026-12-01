import { labelsOf } from "./bookcase/model";
import type { Template } from "./bookcase/types";
import type { BookCopy, Layout } from "./types";

// Pure helpers that turn the stored layout (floors with bookcases, bookcase types) into things the UI can
// list and print. A place is the pair (bookcase uid = FloorItem.id, cell uid = a cell id of its type).

export interface Bookcase {
  /** `FloorItem.id`. */
  uid: string;
  floorId: string;
  floorName: string;
  label: string;
  template: Template;
}

export interface CellOption {
  id: string;
  tier: number;
  cell: number;
}

/** Bookcases that have a type chosen (only those have cells to put books in), in floor order. */
export function listBookcases(layout: Layout): Bookcase[] {
  const types = new Map(layout.templates.map((tp) => [tp.id, tp]));
  const out: Bookcase[] = [];
  for (const f of layout.floors) {
    for (const it of f.items) {
      const template = it.templateId ? types.get(it.templateId) : undefined;
      if (template) out.push({ uid: it.id, floorId: f.id, floorName: f.name, label: it.label, template });
    }
  }
  return out;
}

/** Cells of a bookcase type, top shelf first, left to right, with the numbers people see. */
export function cellOptions(template: Template): CellOption[] {
  return labelsOf(template).flatMap((l) => l.cells.map((c) => ({ id: c.id, tier: l.tier, cell: c.cell })));
}

/** "1F · Case A · Tier 2, cell 3", or null when the place is not in the layout any more. */
export function placeText(layout: Layout, bookcaseUid: string | null, cellUid: string | null, cellLabel: (tier: number, cell: number) => string): string | null {
  if (!bookcaseUid || !cellUid) return null;
  const bc = listBookcases(layout).find((b) => b.uid === bookcaseUid);
  const opt = bc && cellOptions(bc.template).find((c) => c.id === cellUid);
  return bc && opt ? [bc.floorName, bc.label, cellLabel(opt.tier, opt.cell)].filter(Boolean).join(" · ") : null;
}

/** Copies per cell id (all copies, also those of trashed books). */
export function usageByCell(copies: readonly BookCopy[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of copies) if (c.cellUid) out[c.cellUid] = (out[c.cellUid] ?? 0) + 1;
  return out;
}

/** A book's first copy, the one the book dialog edits. Copies arrive ordered by creation. */
export function firstCopyByBook(copies: readonly BookCopy[]): Map<string, BookCopy> {
  const m = new Map<string, BookCopy>();
  for (const c of copies) if (!m.has(c.bookUid)) m.set(c.bookUid, c);
  return m;
}
