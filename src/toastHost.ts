// Where the toast lives. A modal <dialog> sits in the top layer and makes the rest of the page inert, so a toast
// outside it is drawn behind it and its "Undo" cannot be pressed. The toast moves into the top open modal and
// back to its home when no modal is open.

/**
 * The element the toast belongs in. `active` is the open dialog holding focus (focus can only be in the top modal,
 * since everything else is inert); without it the last open dialog wins; with none open, `home`.
 */
export function pickToastHost<T>(active: T | null, open: readonly T[], home: T): T {
  if (active !== null && open.includes(active)) return active;
  return open.length ? open[open.length - 1] : home;
}
