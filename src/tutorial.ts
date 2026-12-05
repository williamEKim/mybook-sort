// The getting-started tutorial: whether it opens by itself when the app starts.
// Remembered on this device only, like the language and appearance; it is not part of a backup.
//   no value: open only for a new user (no records yet)
//   "1":      the user kept "Show this next time" checked, so open every time
//   "0":      the user unchecked it, so never open by itself (the help window can still open it)

const KEY = "mybooksort.tutorial";

export const TUTORIAL_STEPS = 4;

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** True when the tutorial should open at start-up; `recordCount` counts the library and the trash. */
export function shouldAutoShowTutorial(recordCount: number): boolean {
  const v = read();
  if (v === "1") return true;
  if (v === "0") return false;
  return recordCount === 0;
}

/** The state of the "Show this next time" checkbox: unchecked until the user checks it, so closing the first
 *  automatic showing as it is saves "0". */
export function getShowNextTime(): boolean {
  return read() === "1";
}

export function setShowNextTime(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* storage unavailable: the choice just won't persist */
  }
}
