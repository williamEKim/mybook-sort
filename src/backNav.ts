// Android back button. The app is one page, so without help "back" leaves it at once. Here a back press first
// closes an open window, then the menu drawer, then leaves selection mode, then returns from another tab to the library, and only
// a second press within two seconds leaves the app.
//
// Two ways to receive the press:
//  - Native (the APK): MainActivity owns the back callback and asks the page through `window.__mybooksortBack()`;
//    the page answers "handled" or "exit" and the activity finishes on "exit". The WebView's own history is not
//    involved. (A v0.6.2 attempt with a history entry did not work in the APK: Android went back to the launcher.)
//  - History guard (the installed web app on Android): a spare history entry sits on top of the page, "back" pops
//    it, and the next tap puts a guard back. The guard is added from a tap, not from the popstate handler,
//    because Chrome skips history entries a page added without a user gesture.

export type BackAction = "closeDialog" | "closeDrawer" | "exitSelection" | "toLibrary" | "armExit" | "exit";

export interface BackState {
  dialogOpen: boolean;
  /** The left panel is open as a drawer (narrow screens). */
  drawerOpen?: boolean;
  selecting: boolean;
  view: string;
  /** A first press at the library was seen in the last two seconds. */
  armed: boolean;
}

export function decideBack(s: BackState): BackAction {
  if (s.dialogOpen) return "closeDialog";
  if (s.drawerOpen) return "closeDrawer";
  if (s.selecting) return "exitSelection";
  if (s.view !== "library") return "toLibrary";
  return s.armed ? "exit" : "armExit";
}

export interface BackDeps {
  state(): Omit<BackState, "armed">;
  closeTopDialog(): void;
  closeDrawer?(): void;
  exitSelection(): void;
  toLibrary(): void;
  /** "Press back again to exit". */
  hint(): void;
}

export const EXIT_WINDOW_MS = 2000;

/** One back press: does what it can and says whether the page handled it or the app should now exit. */
export function createBackHandler(deps: BackDeps): () => "handled" | "exit" {
  let armed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    const action = decideBack({ ...deps.state(), armed });
    if (action === "closeDialog") deps.closeTopDialog();
    else if (action === "closeDrawer") deps.closeDrawer?.();
    else if (action === "exitSelection") deps.exitSelection();
    else if (action === "toLibrary") deps.toLibrary();
    else if (action === "armExit") {
      armed = true;
      clearTimeout(timer);
      timer = setTimeout(() => (armed = false), EXIT_WINDOW_MS);
      deps.hint();
    } else return "exit";
    return "handled";
  };
}

/** The APK: MainActivity calls this on every back press. */
export function installNativeBack(deps: BackDeps): void {
  const handle = createBackHandler(deps);
  (window as unknown as { __mybooksortBack: () => string }).__mybooksortBack = handle;
}

/** The installed web app: back pops a spare history entry. */
export function installHistoryBack(deps: BackDeps): void {
  const handle = createBackHandler(deps);
  let guarded = false;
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
    if (handle() === "exit") history.back(); // the entry below is the page's first one: this leaves the app
  });
}