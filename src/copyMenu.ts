// Read-only book view: tapping a value shows a small "Copy" button just above it. The button copies that one value
// (a tag copies only itself). Nothing is shown while text is selected, so selecting and copying by hand keeps working.

export interface CopyMenuDeps {
  t(key: string): string;
  /** The scrolling container the button lives in (it moves with the content). */
  host: HTMLElement;
  /** The text a tapped element stands for, or null when it has none. Only asked while `active()`. */
  resolve(target: HTMLElement): { text: string; anchor: HTMLElement } | null;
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
    pop?.remove();
    pop = null;
    anchor = null;
  };

  host.addEventListener("scroll", hide, { passive: true });
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (pop && !pop.contains(e.target as Node)) hide();
    },
    true,
  );

  host.addEventListener("click", (e) => {
    if (!deps.active()) return;
    const target = e.target as HTMLElement;
    if (pop?.contains(target)) return;
    // give a selection started by this tap a moment to settle, then decide
    window.setTimeout(() => {
      if (hasSelection(target)) return hide();
      const hit = deps.resolve(target);
      if (!hit || !hit.text) return hide();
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
      host.append(button);
      pop = button;
      const hr = host.getBoundingClientRect();
      const ar = hit.anchor.getBoundingClientRect();
      const bw = button.offsetWidth;
      const bh = button.offsetHeight;
      let top = ar.top - hr.top + host.scrollTop - bh - 4;
      if (ar.top - hr.top < bh + 6) top = ar.bottom - hr.top + host.scrollTop + 4; // no room above: below
      const left = Math.min(Math.max(ar.left - hr.left + host.scrollLeft, 4), Math.max(4, host.clientWidth - bw - 4));
      button.style.top = `${top}px`;
      button.style.left = `${left}px`;
    }, 30);
  });
  return { hide };
}
