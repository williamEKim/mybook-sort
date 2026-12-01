import { labelsOf } from "./bookcase/model";
import type { Template } from "./bookcase/types";
import type { Floor, FloorItem } from "./floorplan/types";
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

/** Text the `loc:` search looks at: floor, bookcase, tier and cell in both languages, and the note. */
export function placeSearchText(layout: Layout, bookcaseUid: string | null, cellUid: string | null, note: string): string | null {
  const bc = bookcaseUid ? listBookcases(layout).find((b) => b.uid === bookcaseUid) : undefined;
  const opt = bc && cellUid ? cellOptions(bc.template).find((c) => c.id === cellUid) : undefined;
  if (!bc || !opt) return note.trim() ? note.trim() : null;
  return [bc.floorName, bc.label, `tier ${opt.tier} cell ${opt.cell}`, `${opt.tier}단 ${opt.cell}번 칸`, note].filter(Boolean).join(" · ");
}

export interface PlaceGroup {
  /** `FloorItem.id` of the bookcase. */
  uid: string;
  floorId: string;
  floorName: string;
  bookcase: string;
  tiers: { tier: number; cells: { cell: number; id: string; bookUids: string[] }[] }[];
}

/** Which books stand where, for the "Places" view. Only cells that hold a book are listed (all cells with `includeEmpty`); `unplaced` holds the rest. */
export function groupByPlace(layout: Layout, copies: readonly BookCopy[], bookUids: ReadonlySet<string>, opts: { includeEmpty?: boolean } = {}): { groups: PlaceGroup[]; unplaced: string[] } {
  const placed = new Set<string>();
  const at = new Map<string, string[]>(); // `${bookcase}\u0000${cell}` -> book uids
  for (const c of copies) {
    if (!bookUids.has(c.bookUid) || !c.bookcaseUid || !c.cellUid) continue;
    const k = `${c.bookcaseUid}\u0000${c.cellUid}`;
    const arr = at.get(k) ?? [];
    if (!arr.includes(c.bookUid)) arr.push(c.bookUid);
    at.set(k, arr);
    placed.add(c.bookUid);
  }
  const groups: PlaceGroup[] = listBookcases(layout).map((b) => {
    const tiers = new Map<number, { cell: number; id: string; bookUids: string[] }[]>();
    for (const o of cellOptions(b.template)) {
      const uids = at.get(`${b.uid}\u0000${o.id}`) ?? (opts.includeEmpty ? [] : undefined);
      if (uids) tiers.set(o.tier, [...(tiers.get(o.tier) ?? []), { cell: o.cell, id: o.id, bookUids: uids }]);
    }
    return { uid: b.uid, floorId: b.floorId, floorName: b.floorName, bookcase: b.label, tiers: [...tiers].map(([tier, cells]) => ({ tier, cells })) };
  });
  const everyone = [...bookUids];
  return { groups, unplaced: everyone.filter((u) => !placed.has(u)) };
}

export interface FoundPlace {
  floor: Floor;
  item: FloorItem;
  template: Template;
  tier: number;
  cell: number;
}

/** Everything needed to show where a place is: its floor, bookcase, type and the tier/cell numbers. */
export function findPlace(layout: Layout, bookcaseUid: string | null, cellUid: string | null): FoundPlace | null {
  if (!bookcaseUid || !cellUid) return null;
  const types = new Map(layout.templates.map((tp) => [tp.id, tp]));
  for (const floor of layout.floors) {
    const item = floor.items.find((i) => i.id === bookcaseUid);
    const template = item?.templateId ? types.get(item.templateId) : undefined;
    const opt = template && cellOptions(template).find((c) => c.id === cellUid);
    if (item && template && opt) return { floor, item, template, tier: opt.tier, cell: opt.cell };
  }
  return null;
}
