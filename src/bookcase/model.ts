import { MAX_CELLS, MAX_NAME, MAX_TIERS, type Cell, type Template, type Tier, type TierNumbering } from "./types";

// Pure functions on templates. Nothing here mutates its input; ids for new tiers and cells come from the caller.

export type NewId = () => string;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.trunc(n)));

export function makeTemplate(id: string, name: string, counts: number[], newId: NewId, numbering: TierNumbering = "bottom-up"): Template {
  const list = counts.slice(0, MAX_TIERS).map((n) => clamp(n, 1, MAX_CELLS));
  return {
    id,
    name: name.trim().slice(0, MAX_NAME),
    numbering,
    tiers: (list.length ? list : [1]).map((n) => ({ id: newId(), cells: Array.from({ length: n }, () => ({ id: newId() })) })),
  };
}

/** Number shown for the tier at drawn position `index` (0 = top). */
export function tierNumber(t: Template, index: number): number {
  return t.numbering === "bottom-up" ? t.tiers.length - index : index + 1;
}

export interface TierLabel {
  tierId: string;
  tier: number;
  cells: { id: string; cell: number }[];
}

/** Labels in drawn order (top shelf first), cells left to right starting at 1. */
export function labelsOf(t: Template): TierLabel[] {
  return t.tiers.map((tier, i) => ({ tierId: tier.id, tier: tierNumber(t, i), cells: tier.cells.map((c, j) => ({ id: c.id, cell: j + 1 })) }));
}

export function locateCell(t: Template, cellId: string): { tier: number; cell: number } | null {
  for (const l of labelsOf(t)) {
    const c = l.cells.find((x) => x.id === cellId);
    if (c) return { tier: l.tier, cell: c.cell };
  }
  return null;
}

export function cellIds(t: Template): string[] {
  return t.tiers.flatMap((tier) => tier.cells.map((c) => c.id));
}

/** Cell ids that exist in `before` but not in `after`. */
export function removedCellIds(before: Template, after: Template): string[] {
  const keep = new Set(cellIds(after));
  return cellIds(before).filter((id) => !keep.has(id));
}

export function setName(t: Template, name: string): Template {
  return { ...t, name: name.trim().slice(0, MAX_NAME) };
}

export function setNumbering(t: Template, numbering: TierNumbering): Template {
  return { ...t, numbering };
}

function mapTier(t: Template, tierId: string, fn: (tier: Tier) => Tier): Template {
  return { ...t, tiers: t.tiers.map((x) => (x.id === tierId ? fn(x) : x)) };
}

/** Grows on the right or shrinks from the right, so the ids of cells that stay are unchanged. */
export function setCellCount(t: Template, tierId: string, count: number, newId: NewId): Template {
  const n = clamp(count, 1, MAX_CELLS);
  if (t.tiers.find((x) => x.id === tierId)?.cells.length === n) return t;
  return mapTier(t, tierId, (tier) => {
    if (n === tier.cells.length) return tier;
    const cells: Cell[] = n < tier.cells.length ? tier.cells.slice(0, n) : [...tier.cells, ...Array.from({ length: n - tier.cells.length }, () => ({ id: newId() }))];
    return { ...tier, cells };
  });
}

/** Adds a one-cell tier at drawn position `at` (0 = top, default = top). */
export function addTier(t: Template, newId: NewId, at = 0): Template {
  if (t.tiers.length >= MAX_TIERS) return t;
  const i = clamp(at, 0, t.tiers.length);
  const tier: Tier = { id: newId(), cells: [{ id: newId() }] };
  return { ...t, tiers: [...t.tiers.slice(0, i), tier, ...t.tiers.slice(i)] };
}

/** A template always keeps at least one tier. */
export function removeTier(t: Template, tierId: string): Template {
  if (t.tiers.length <= 1) return t;
  return { ...t, tiers: t.tiers.filter((x) => x.id !== tierId) };
}

/** dir -1 moves the tier up (towards the top shelf), +1 down. */
export function moveTier(t: Template, tierId: string, dir: -1 | 1): Template {
  const i = t.tiers.findIndex((x) => x.id === tierId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= t.tiers.length) return t;
  const tiers = t.tiers.slice();
  [tiers[i], tiers[j]] = [tiers[j], tiers[i]];
  return { ...t, tiers };
}

/** Cells per tier, top to bottom, as "3,2,3". */
export function shorthand(t: Template): string {
  return t.tiers.map((x) => x.cells.length).join(",");
}

/** Parses "3,2,3" (also ";", "/" or spaces as separators). Returns null when it is not 1-12 numbers of 1-12. */
export function parseShorthand(text: string): number[] | null {
  const parts = text.trim().split(/[\s,;/]+/).filter(Boolean);
  if (!parts.length || parts.length > MAX_TIERS) return null;
  const out: number[] = [];
  for (const p of parts) {
    if (!/^\d{1,2}$/.test(p)) return null;
    const n = Number(p);
    if (n < 1 || n > MAX_CELLS) return null;
    out.push(n);
  }
  return out;
}

/** Re-shapes the template to the given counts (top to bottom). Tier i keeps its id and its first cells; extra ones are new, missing ones are dropped. */
export function applyCounts(t: Template, counts: number[], newId: NewId): Template {
  const tiers = counts.map((n, i) => {
    const old = t.tiers[i];
    const tier: Tier = old ?? { id: newId(), cells: [] };
    const cells = tier.cells.slice(0, n);
    while (cells.length < n) cells.push({ id: newId() });
    return { ...tier, cells };
  });
  return { ...t, tiers };
}

/** Throws on anything that is not a valid template, so a bad file never reaches the app. */
export function parseTemplate(raw: unknown): Template {
  const bad = (m: string): never => {
    throw new Error(`Invalid template: ${m}`);
  };
  if (!raw || typeof raw !== "object") return bad("not an object");
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id || o.id.length > 100) bad("id");
  if (typeof o.name !== "string") bad("name");
  if (o.numbering !== "bottom-up" && o.numbering !== "top-down") bad("numbering");
  if (!Array.isArray(o.tiers) || o.tiers.length < 1 || o.tiers.length > MAX_TIERS) bad("tiers");
  const seen = new Set<string>();
  const unique = (id: unknown): string => {
    if (typeof id !== "string" || !id || id.length > 100 || seen.has(id)) return bad("id missing or repeated");
    seen.add(id);
    return id;
  };
  const tiers: Tier[] = (o.tiers as unknown[]).map((rt) => {
    if (!rt || typeof rt !== "object") return bad("tier");
    const r = rt as Record<string, unknown>;
    const id = unique(r.id);
    if (!Array.isArray(r.cells) || r.cells.length < 1 || r.cells.length > MAX_CELLS) return bad("cells");
    const cells = (r.cells as unknown[]).map((rc) => {
      if (!rc || typeof rc !== "object") return bad("cell");
      return { id: unique((rc as Record<string, unknown>).id) };
    });
    return { id, cells };
  });
  return { id: o.id as string, name: (o.name as string).trim().slice(0, MAX_NAME), numbering: o.numbering as TierNumbering, tiers };
}
