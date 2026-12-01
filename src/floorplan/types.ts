// Floor plan contract. The module knows nothing about the library database: it receives a Floor and
// returns a changed Floor. Units are grid cells (not centimetres). All numbers are integers.

export type Rotation = 0 | 90;

/** One piece of furniture on a floor (later: a bookcase instance). `w`/`h` are the unrotated size. */
export interface FloorItem {
  id: string;
  label: string;
  x: number; // left edge, in grid cells
  y: number; // top edge, in grid cells
  w: number;
  h: number;
  rot: Rotation; // 90 swaps the footprint (w and h) on the plan
  /** Which bookcase type (Template.id, see src/bookcase) this is; absent = not chosen yet. */
  templateId?: string;
}

/** What the floor plan needs to know about a bookcase type to offer it in a list. */
export interface TemplateRef {
  id: string;
  name: string;
}

export interface Floor {
  id: string;
  name: string;
  cols: number; // canvas width in grid cells
  rows: number; // canvas height in grid cells
  items: FloorItem[];
}

export const MIN_CANVAS = 4;
/** Default canvas for a new floor: 12 columns is the most comfortable width on a phone. */
export const DEFAULT_COLS = 12;
export const DEFAULT_ROWS = 14;
export const MAX_CANVAS = 60;
export const MAX_LABEL = 60;
