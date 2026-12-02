// Which floor to preselect in the place pickers: the only floor when there is one, otherwise the one used last
// (remembered on this device only; it is not part of a backup).

const KEY = "mybooksort.lastFloor";

export function rememberFloor(id: string): void {
  if (!id) return;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* remembering is a convenience */
  }
}

/** The floor id to preselect among `ids`, or "" when there is nothing to preselect. */
export function preferredFloor(ids: readonly string[]): string {
  if (ids.length === 1) return ids[0];
  try {
    const last = localStorage.getItem(KEY);
    return last && ids.includes(last) ? last : "";
  } catch {
    return "";
  }
}
