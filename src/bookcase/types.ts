// Bookcase template: the layout of one kind of bookcase. A tier is one shelf level, a cell is one compartment on it.
// Books will refer to a cell by its id, so ids never change; the numbers shown to people are computed from the order.

export interface Cell {
  id: string;
}

export interface Tier {
  id: string;
  /** Left to right. */
  cells: Cell[];
}

/** Which end of the bookcase tier number 1 is: the bottom shelf (default) or the top shelf. Display only. */
export type TierNumbering = "bottom-up" | "top-down";

export interface Template {
  id: string;
  name: string;
  numbering: TierNumbering;
  /** Stored in the order they are drawn: first = top shelf. */
  tiers: Tier[];
}

export const MAX_TIERS = 12;
export const MAX_CELLS = 12;
export const MAX_NAME = 60;
