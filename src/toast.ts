// The toast, the confirm dialog and the error toast (moved out of main.ts unchanged).
// Importing this module registers the document-level dialog `close` listener below.

import { $, h } from "./dom";
import { t } from "./i18n";
import { pickToastHost } from "./toastHost";

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function fail(e: unknown) {
  toast(t("toast.error", { error: errorText(e) }));
}

let toastTimer: number | undefined;
let toastFill: number | undefined;
let toastHome: { parent: HTMLElement; next: Node | null } | null = null;

/** Puts the toast in the top open modal, or back in its place in #app; true when it moved. */
function placeToast(el: HTMLElement): boolean {
  toastHome ??= { parent: el.parentElement as HTMLElement, next: el.nextSibling };
  const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")];
  const active = document.activeElement?.closest<HTMLDialogElement>("dialog[open]") ?? null;
  const host = pickToastHost<HTMLElement>(active, open, toastHome.parent);
  if (el.parentElement === host) return false;
  if (host === toastHome.parent) host.insertBefore(el, toastHome.next);
  else host.append(el);
  return true;
}

// Every way a dialog closes (buttons, Esc, back navigation) ends in its close event; the toast leaves with the
// dialog but keeps its message and timer.
document.addEventListener(
  "close",
  (e) => {
    const el = document.getElementById("toast");
    if (el && e.target instanceof HTMLDialogElement && e.target.contains(el)) placeToast(el);
  },
  true,
);

export function toast(message: string, action?: { label: string; run: () => void }) {
  const el = $("toast");
  const moved = placeToast(el);
  el.textContent = "";
  const fill = () => {
    el.textContent = "";
    if (message) el.append(h("span", {}, message));
    if (action) {
      const btn = h("button", { type: "button" }, action.label);
      btn.addEventListener("click", () => {
        el.hidden = true;
        action.run();
      });
      el.append(btn);
    }
  };
  window.cancelAnimationFrame(toastFill ?? 0);
  // A live region that just moved may not announce a change made in the same frame: fill it on the next one.
  if (moved) toastFill = window.requestAnimationFrame(fill);
  else fill();
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), action ? 7000 : 4500);
}

export function confirmDialog(message: string, okLabel: string): Promise<boolean> {
  const dlg = $<HTMLDialogElement>("confirm-dialog");
  $("confirm-text").textContent = message;
  $("confirm-ok").textContent = okLabel;
  dlg.returnValue = "";
  return new Promise((resolve) => {
    dlg.addEventListener("close", () => resolve(dlg.returnValue === "ok"), { once: true });
    dlg.showModal();
  });
}
