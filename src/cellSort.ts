// Order of the books inside one cell of the bookcase window. It is a view setting remembered per cell
// (the stored copies keep no order of their own), so sorting never changes any data.

export type SortMode = "added" | "title" | "author";
export const SORT_MODES: readonly SortMode[] = ["added", "title", "author"];

const KEY = "mybooksort.cellSort";
const collator = new Intl.Collator(["ko", "en"], { numeric: true, sensitivity: "base" });

export interface SortKey {
  title: string;
  author: string;
}

/** Returns the uids in the wanted order. "added" keeps the incoming order; books without an author come last. Never mutates. */
export function sortUids(uids: readonly string[], byUid: ReadonlyMap<string, SortKey>, mode: SortMode): string[] {
  const out = [...uids];
  if (mode === "added") return out;
  const key = (u: string, field: "title" | "author") => (byUid.get(u)?.[field] ?? "").trim();
  return out.sort((a, b) => {
    if (mode === "author") {
      const x = key(a, "author");
      const y = key(b, "author");
      if (!x !== !y) return x ? -1 : 1;
      const c = collator.compare(x, y);
      if (c) return c;
    }
    return collator.compare(key(a, "title"), key(b, "title"));
  });
}

function isMode(v: unknown): v is SortMode {
  return typeof v === "string" && (SORT_MODES as readonly string[]).includes(v);
}

export function loadSorts(): Record<string, SortMode> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => isMode(v))) as Record<string, SortMode>;
  } catch {
    return {};
  }
}

/** Remembers the mode of one cell ("added" is the default and is not stored). */
export function saveSort(cellId: string, mode: SortMode): void {
  try {
    const all = loadSorts();
    if (mode === "added") delete all[cellId];
    else all[cellId] = mode;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable: the choice only lasts until the window closes */
  }
}
