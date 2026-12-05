// Read-only book view. The main values (title, author, publisher, description) are copy boxes: a tap, click,
// Enter or Space on the box copies it at once, with a check icon and a short "Copied" note. Other marked text
// (the place lines) still shows a small "Copy" button at its side on tap (tapping again hides it); a copy box
// never shows that button. Nothing is copied while text is selected, so selecting and copying by hand keeps working.

import { alertIcon, checkIcon, copyIcon } from "./icons";

export interface CopyMenuDeps {
  t(key: string): string;
  /** The scrolling container the button lives in (it moves with the content). */
  host: HTMLElement;
  /** The text a tapped element stands for, or null when it has none. Only asked while `active()`. */
  resolve(target: HTMLElement): { text: string; anchor: HTMLElement; instant?: boolean } | null;
  active(): boolean;
  /** Polite live region that reads out the result of a copy-box copy. */
  status: HTMLElement;
}

export interface CopyEnv {
  clipboard?: { writeText(text: string): Promise<void> } | null;
  /** Synchronous copy (execCommand); true when it worked. */
  fallback(text: string): boolean;
}

/**
 * Clipboard API first. Without it (plain http on a LAN address is not a secure context, so `navigator.clipboard`
 * is missing) the fallback runs synchronously, still inside the user's tap, which Safari requires.
 */
export function copyTextWith(text: string, env: CopyEnv): Promise<boolean> {
  const clipboard = env.clipboard;
  if (!clipboard || typeof clipboard.writeText !== "function") return Promise.resolve(env.fallback(text));
  let pending: Promise<void>;
  try {
    pending = clipboard.writeText(text);
  } catch {
    return Promise.resolve(env.fallback(text));
  }
  return pending.then(
    () => true,
    () => env.fallback(text),
  );
}

/**
 * The old way: select a temporary textarea and run the copy command. The textarea goes into `container`, which must
 * be inside an open modal dialog when there is one: everything outside a modal dialog is inert and cannot be selected.
 * iOS needs it readonly (no keyboard), 16px (no zoom) and setSelectionRange (select() alone selects nothing).
 */
export function execCopy(text: string, container: HTMLElement): boolean {
  const back = document.activeElement as HTMLElement | null;
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.readOnly = true;
  ta.tabIndex = -1;
  ta.setAttribute("aria-hidden", "true");
  ta.style.cssText = "position:fixed;top:0;left:-9999px;font-size:16px;opacity:0;";
  container.append(ta);
  try {
    ta.focus({ preventScroll: true });
    ta.select();
    ta.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    ta.remove();
    back?.focus?.({ preventScroll: true });
  }
}

export function copyText(text: string, container: HTMLElement = document.body): Promise<boolean> {
  return copyTextWith(text, { clipboard: navigator.clipboard, fallback: (s) => execCopy(s, container) });
}

/** A click right after dragging over the box's text is a selection, not a copy request. */
export function selectionBlocksCopy(selectedText: string, insideBox: boolean): boolean {
  return insideBox && selectedText.length > 0;
}

/** A copy box: the value, then a small copy icon at the right. `name` is its accessible name ("Copy: Author"). */
export function makeCopyBox(text: string, name: string, textId: string): HTMLElement {
  const box = document.createElement("div");
  box.className = "copy-box";
  box.setAttribute("role", "button");
  box.tabIndex = 0;
  box.dataset.copy = text;
  box.setAttribute("aria-label", name);
  box.setAttribute("aria-describedby", textId);
  const value = document.createElement("span");
  value.className = "copy-box-text";
  value.id = textId;
  value.textContent = text;
  const icon = document.createElement("span");
  icon.className = "copy-box-ico";
  icon.append(copyIcon());
  box.append(value, icon);
  return box;
}

function hasSelection(target: HTMLElement): boolean {
  if (window.getSelection()?.toString()) return true;
  const field = target.closest("input, textarea");
  return !!field && (field as HTMLInputElement).selectionStart !== (field as HTMLInputElement).selectionEnd;
}

export function setupCopyMenu(deps: CopyMenuDeps): { hide(): void } {
  const { host, t } = deps;
  let pop: HTMLButtonElement | null = null;
  let anchor: HTMLElement | null = null;
  let timer = 0;

  const hide = () => {
    window.clearTimeout(timer);
    anchor?.classList.remove("copy-pad");
    pop?.remove();
    pop = null;
    anchor = null;
  };

  host.addEventListener("scroll", hide, { passive: true });
  document.addEventListener(
    "pointerdown",
    (e) => {
      const t = e.target as Node;
      if (pop && !pop.contains(t) && !anchor?.contains(t)) hide(); // a tap on the same box toggles in the click handler
    },
    true,
  );

  const boxTimers = new WeakMap<HTMLElement, number>();
  const setBoxIcon = (box: HTMLElement, icon: SVGSVGElement) => box.querySelector(".copy-box-ico")?.replaceChildren(icon);

  // Runs inside the tap or key press (no timer before copyText), so the synchronous fallback still counts as the
  // user's gesture.
  const copyBox = async (box: HTMLElement) => {
    hide();
    const ok = await copyText(box.dataset.copy ?? "", host);
    const message = t(ok ? "copy.done" : "copy.failed");
    window.clearTimeout(boxTimers.get(box));
    setBoxIcon(box, ok ? checkIcon() : alertIcon());
    box.dataset.done = message;
    box.classList.toggle("copy-ok", ok);
    box.classList.toggle("copy-fail", !ok);
    // clear first so the same message is read again on a second copy
    deps.status.textContent = "";
    requestAnimationFrame(() => (deps.status.textContent = message));
    boxTimers.set(
      box,
      window.setTimeout(() => {
        box.classList.remove("copy-ok", "copy-fail");
        setBoxIcon(box, copyIcon());
      }, 1500),
    );
  };

  host.addEventListener("keydown", (e) => {
    const box = (e.target as HTMLElement).closest<HTMLElement>(".copy-box");
    if (!box || !deps.active() || (e.key !== "Enter" && e.key !== " ") || e.repeat) return;
    e.preventDefault(); // Space would scroll the dialog
    void copyBox(box);
  });

  host.addEventListener("click", (e) => {
    if (!deps.active()) return;
    const target = e.target as HTMLElement;
    if (pop?.contains(target)) return;
    // A copy box copies by itself and never gets the "Copy" button below.
    const box = target.closest<HTMLElement>(".copy-box");
    if (box) {
      const sel = window.getSelection();
      const inside = !!sel && !sel.isCollapsed && (box.contains(sel.anchorNode) || box.contains(sel.focusNode));
      if (!selectionBlocksCopy(sel?.toString() ?? "", inside)) void copyBox(box);
      else hide();
      return;
    }
    // give a selection started by this tap a moment to settle, then decide
    window.setTimeout(async () => {
      if (hasSelection(target)) return hide();
      const hit = deps.resolve(target);
      if (!hit || !hit.text || hit.anchor.closest(".copy-box")) return hide();
      if (hit.instant) {
        // copies at once (no button, so nothing around it moves); the box flashes "Copied"
        hide();
        const ok = await copyText(hit.text, host);
        hit.anchor.dataset.done = t(ok ? "copy.done" : "copy.failed");
        hit.anchor.classList.add("copied");
        window.setTimeout(() => hit.anchor.classList.remove("copied"), 1000);
        return;
      }
      if (anchor === hit.anchor) return hide();
      hide();
      anchor = hit.anchor;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "copy-pop small";
      button.textContent = t("copy.button");
      button.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const ok = await copyText(hit.text, host);
        button.textContent = t(ok ? "copy.done" : "copy.failed");
        window.clearTimeout(timer);
        timer = window.setTimeout(hide, 900);
      });
      pop = button;
      if (hit.anchor instanceof HTMLInputElement || hit.anchor instanceof HTMLTextAreaElement) {
        // a text box: the button sits at its right end (top right for a multi-line box), inside the field's own frame
        const field = hit.anchor.closest<HTMLElement>(".field") ?? host;
        button.classList.add("copy-over");
        field.append(button);
        hit.anchor.classList.add("copy-pad");
        const multi = hit.anchor instanceof HTMLTextAreaElement;
        const top = hit.anchor.offsetTop + (multi ? 6 : Math.max(0, (hit.anchor.offsetHeight - button.offsetHeight) / 2));
        button.style.top = `${top}px`;
      } else {
        // plain text (heading, place line): the button follows the text on the same line
        button.classList.add("copy-inline");
        hit.anchor.append(" ", button);
      }
    }, 30);
  });
  return { hide };
}
