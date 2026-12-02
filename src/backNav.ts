// Android back button. The app is one page, so without help "back" leaves it at once. Here a back press first
// closes an open window, then leaves selection mode, then returns to the library, and only a second press
// within two seconds leaves the app.
//
// How: a spare history entry (the "guard") sits on top of the page; "back" pops it, we handle the press and
// the next tap puts a guard back. The guard is added from a tap, not from the popstate handler, because Chrome
// skips history entries a page added without a user gesture.

export type BackAction = "closeDialog" | "exitSelection" | "toLibrary" | "armExit" | "exit";

export interface BackState {
  dialogOpen: boolean;
  selecting: boolean;
  view: string;
  /** A first press at the library was seen in the last two seconds. */
  armed: boolean;
}

export function decideBack(s: BackState): BackAction {
  if (s.dialogOpen) return "closeDialog";
  if (s.selecting) return "exitSelection";
  if (s.view !== "library") return "toLibrary";
  return s.armed ? "exit" : "armExit";
}

export interface BackDeps {
  state(): Omit<BackState, "armed">;
  closeTopDialog(): void;
  exitSelection(): void;
  toLibrary(): void;
  /** "Press back again to exit". */
  hint(): void;
  /** Leaves the app (second press). */
  exit(): void;
}

export const EXIT_WINDOW_MS = 2000;

export function installBackNav(deps: BackDeps): void {
  let guarded = false;
  let armed = false;
  let timer = 0;

  document.addEventListener(
    "pointerdown",
    () => {
      if (guarded) return;
      history.pushState({ mybooksortGuard: true }, "");
      guarded = true;
    },
    true,
  );

  window.addEventListener("popstate", () => {
    if (!guarded) return; // not our entry
    guarded = false;
    const action = decideBack({ ...deps.state(), armed });
    if (action === "closeDialog") deps.closeTopDialog();
    else if (action === "exitSelection") deps.exitSelection();
    else if (action === "toLibrary") deps.toLibrary();
    else if (action === "armExit") {
      armed = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => (armed = false), EXIT_WINDOW_MS);
      deps.hint();
    } else deps.exit();
  });
}
