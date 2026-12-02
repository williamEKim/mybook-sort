// Read-only book view: tapping a value shows a small "Copy" button inside the same box, at its side (tapping the box
// again hides it). The button copies that one value
// (a tag copies only itself). Nothing is shown while text is selected, so selecting and copying by hand keeps working.

export interface CopyMenuDeps {
  t(key: string): string;
  /** The scrolling container the button lives in (it moves with the content). */
  host: HTMLElement;
  /** The text a tapped element stands for, or null when it has none. Only asked while `active()`. */
  resolve(target: HTMLElement): { text: string; anchor: HTMLElement; instant?: boolean } | null;
  active(): boolean;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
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

  host.addEventListener("click", (e) => {
    if (!deps.active()) return;
    const target = e.target as HTMLElement;
    if (pop?.contains(target)) return;
    // give a selection started by this tap a moment to settle, then decide
    window.setTimeout(async () => {
      if (hasSelection(target)) return hide();
      const hit = deps.resolve(target);
      if (!hit || !hit.text) return hide();
      if (hit.instant) {
        // copies at once (no button, so nothing around it moves); the box flashes "Copied"
        hide();
        const ok = await copyText(hit.text);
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
        const ok = await copyText(hit.text);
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
