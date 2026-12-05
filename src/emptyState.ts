// Which empty state the main area shows (docs/design.md section 6): icon, title, description and action follow from it.

export type EmptyKind = "places" | "library" | "trash" | "noResults";

export interface EmptyInput {
  view: "library" | "places" | "trash";
  /** Records in the current view before search and filters. */
  total: number;
  /** Records left after search and filters. */
  shown: number;
  /** Whether the layout has at least one bookcase. */
  hasLayout: boolean;
}

export function emptyKind({ view, total, shown, hasLayout }: EmptyInput): EmptyKind | null {
  // The Places tab without bookcases has one thing to do first, so its state wins over the others.
  if (view === "places" && !hasLayout) return "places";
  if (shown > 0) return null;
  if (total === 0) return view === "trash" ? "trash" : "library";
  return "noResults";
}
