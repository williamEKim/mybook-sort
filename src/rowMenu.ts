// The "⋮" menu of a list row. Only one menu is open at a time; closing it returns focus to its button.
// The DOM work sits behind `MenuView` so the open/close and keyboard rules can be tested without a browser.

export interface MenuView {
  /** Shows or hides the menu and keeps the button's aria-expanded in step. */
  setOpen(open: boolean): void;
  count(): number;
  focusItem(i: number): void;
  focusButton(): void;
  /** Runs item `i` (the menu is already closed). */
  activate(i: number): void;
}

export interface MenuGroup<V extends MenuView> {
  current(): V | null;
  open(view: V, at?: "first" | "last"): void;
  close(returnFocus: boolean): void;
  toggle(view: V): void;
  /** A key on a menu button. True when it was handled (the caller prevents the default). */
  buttonKey(view: V, key: string): boolean;
  /** A key inside the open menu. True when it was handled. */
  menuKey(key: string): boolean;
}

export function createMenuGroup<V extends MenuView>(): MenuGroup<V> {
  let cur: V | null = null;
  let active = -1;

  function move(i: number): void {
    if (!cur) return;
    const n = cur.count();
    if (!n) return;
    active = ((i % n) + n) % n;
    cur.focusItem(active);
  }

  function open(view: V, at: "first" | "last" = "first"): void {
    if (cur && cur !== view) close(false);
    cur = view;
    view.setOpen(true);
    move(at === "last" ? view.count() - 1 : 0);
  }

  function close(returnFocus: boolean): void {
    if (!cur) return;
    const view = cur;
    cur = null;
    active = -1;
    view.setOpen(false);
    if (returnFocus) view.focusButton();
  }

  return {
    current: () => cur,
    open,
    close,
    toggle: (view) => (cur === view ? close(true) : open(view)),
    buttonKey(view, key) {
      if (key === "Enter" || key === " " || key === "ArrowDown") open(view, "first");
      else if (key === "ArrowUp") open(view, "last");
      else return false;
      return true;
    },
    menuKey(key) {
      if (!cur) return false;
      switch (key) {
        case "ArrowDown":
          move(active + 1);
          return true;
        case "ArrowUp":
          move(active - 1);
          return true;
        case "Home":
          move(0);
          return true;
        case "End":
          move(cur.count() - 1);
          return true;
        case "Escape":
          close(true);
          return true;
        case "Tab":
          close(false); // let the browser move focus on
          return false;
        case "Enter":
        case " ": {
          const view = cur;
          const i = active;
          close(true);
          if (i >= 0) view.activate(i);
          return true;
        }
      }
      return false;
    },
  };
}

export interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Where to put a fixed menu of `w` x `h` next to its button: below and right-aligned, above when it does not fit. */
export function placeMenu(btn: Box, w: number, h: number, vw: number, vh: number, gap = 4, margin = 8): { left: number; top: number } {
  const left = Math.max(margin, Math.min(btn.right - w, vw - w - margin));
  const below = vh - btn.bottom - gap - margin;
  const above = btn.top - gap - margin;
  const up = h > below && above > below;
  const top = up ? Math.max(margin, btn.top - gap - h) : btn.bottom + gap;
  return { left, top };
}
