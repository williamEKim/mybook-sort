// List or grid for the Library and Trash (docs/design.md 9-2): grid unless the user chose otherwise.
// Remembered on this device only; it is not part of a backup.

export type ViewMode = "grid" | "list";

const KEY = "mybooksort.viewMode";

export function loadViewMode(): ViewMode {
  try {
    return localStorage.getItem(KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

export function saveViewMode(mode: ViewMode): void {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* remembering is a convenience */
  }
}
