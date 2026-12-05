// Tracks whether the last input was a pointer or the keyboard, as `data-input` on <html>.
// Browsers' :focus-visible heuristic shows a ring when script moves focus (closing the drawer, opening a dialog)
// even after a tap, notably on iPhone Safari where tapping a button does not focus it. The CSS hides the ring
// in pointer mode; keyboard users switch back with any navigation key.

export type InputMode = "pointer" | "keyboard";

// Only navigation keys: typing text or pressing Enter on a soft keyboard should not bring the ring back.
const NAV_KEYS = new Set(["Tab", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

/** The mode this event switches to, or null to keep the current one. */
export function nextInputMode(ev: { type: string; key?: string }): InputMode | null {
  if (ev.type === "pointerdown") return "pointer";
  if (ev.type === "keydown" && ev.key !== undefined && NAV_KEYS.has(ev.key)) return "keyboard";
  return null;
}

export function installInputMode(doc: Document = document): void {
  const root = doc.documentElement;
  const update = (ev: Event) => {
    const mode = nextInputMode(ev as KeyboardEvent);
    if (mode && root.dataset.input !== mode) root.dataset.input = mode;
  };
  doc.addEventListener("pointerdown", update, { capture: true, passive: true });
  doc.addEventListener("keydown", update, { capture: true, passive: true });
}
