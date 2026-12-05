import { closeIcon, importIcon, placeIcon, plusIcon, searchIcon } from "./icons";
import { getShowNextTime, setShowNextTime, TUTORIAL_STEPS } from "./tutorial";

// The getting-started window: four steps of text with one icon each, Back/Next, and "Show this next time".

const ICONS = [plusIcon, searchIcon, placeIcon, importIcon];

/** Wires the window and returns a function that opens it at the first step. */
export function setupTutorial(t: (key: string, vars?: Record<string, string | number>) => string): () => void {
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const dlg = el<HTMLDialogElement>("tutorial-dialog");
  const icon = el("tutorial-icon");
  const heading = el("tutorial-heading");
  const text = el("tutorial-text");
  const count = el("tutorial-count");
  const again = el<HTMLInputElement>("tutorial-again");
  const prev = el<HTMLButtonElement>("tutorial-prev");
  const next = el<HTMLButtonElement>("tutorial-next");
  let step = 0;

  function render() {
    const n = step + 1;
    const last = n === TUTORIAL_STEPS;
    icon.replaceChildren(ICONS[step]());
    heading.textContent = t(`tutorial.${n}.title`);
    text.textContent = t(`tutorial.${n}.body`);
    count.textContent = t("tutorial.step", { n, total: TUTORIAL_STEPS });
    prev.hidden = step === 0;
    next.textContent = t(last ? "tutorial.start" : "tutorial.next");
    next.focus();
  }

  prev.addEventListener("click", () => {
    if (step > 0) step--;
    render();
  });
  next.addEventListener("click", () => {
    if (step === TUTORIAL_STEPS - 1) dlg.close();
    else {
      step++;
      render();
    }
  });
  el("tutorial-close").append(closeIcon());
  el("tutorial-close").addEventListener("click", () => dlg.close());
  // Every way out (buttons, Esc, the Android back button) ends here.
  dlg.addEventListener("close", () => setShowNextTime(again.checked));

  return () => {
    step = 0;
    again.checked = getShowNextTime();
    dlg.showModal();
    render();
  };
}
