// Drag and drop for the Places view's arrange mode, with pointer events so it works with a mouse and with
// touch alike (the HTML5 drag API does not on phones). A mouse starts a drag after a few pixels; touch needs
// a short press first, so a swipe still scrolls the page. Dragging near the top or bottom edge scrolls.

export interface DragOptions {
  /** The container whose `.pv-book[data-copy]` pills can be dragged. */
  root: HTMLElement;
  enabled(): boolean;
  /** Called with the dragged copy's uid and the drop target (the element with `data-drop`), or null when dropped elsewhere. */
  onDrop(copyUid: string, target: HTMLElement | null): void;
}

const MOUSE_SLOP = 5;
const TOUCH_SLOP = 8;
const PRESS_MS = 350;
const EDGE = 70;

export function setupDrag(opts: DragOptions): void {
  let start: { x: number; y: number; pill: HTMLElement; id: number; touch: boolean; timer: number } | null = null;
  let drag: { pill: HTMLElement; ghost: HTMLElement; hot: HTMLElement | null; x: number; y: number; raf: number } | null = null;
  let suppressClick = false;

  const targetAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest("[data-drop]") as HTMLElement | null) ?? null;

  function begin() {
    if (!start) return;
    const { pill } = start;
    const ghost = pill.cloneNode(true) as HTMLElement;
    ghost.classList.add("pv-ghost");
    ghost.removeAttribute("data-act");
    document.body.append(ghost);
    pill.classList.add("pv-dragging");
    document.body.classList.add("pv-drag-on");
    drag = { pill, ghost, hot: null, x: start.x, y: start.y, raf: 0 };
    place();
    loop();
  }

  function place() {
    if (!drag) return;
    drag.ghost.style.left = `${drag.x}px`;
    drag.ghost.style.top = `${drag.y}px`;
    const hot = targetAt(drag.x, drag.y);
    if (hot !== drag.hot) {
      drag.hot?.classList.remove("drop-hot");
      hot?.classList.add("drop-hot");
      drag.hot = hot;
    }
  }

  function loop() {
    if (!drag) return;
    const vh = window.innerHeight;
    if (drag.y < EDGE) window.scrollBy(0, -Math.ceil((EDGE - drag.y) / 5));
    else if (drag.y > vh - EDGE) window.scrollBy(0, Math.ceil((drag.y - (vh - EDGE)) / 5));
    drag.raf = requestAnimationFrame(loop);
  }

  function finish(drop: boolean) {
    if (start) window.clearTimeout(start.timer);
    const d = drag;
    const s = start;
    start = null;
    drag = null;
    cleanup();
    if (!d || !s) return;
    cancelAnimationFrame(d.raf);
    d.ghost.remove();
    d.pill.classList.remove("pv-dragging");
    d.hot?.classList.remove("drop-hot");
    document.body.classList.remove("pv-drag-on");
    suppressClick = true;
    window.setTimeout(() => (suppressClick = false), 0);
    if (drop) opts.onDrop(d.pill.dataset.copy!, targetAt(d.x, d.y));
  }

  const onMove = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    if (drag) {
      drag.x = e.clientX;
      drag.y = e.clientY;
      place();
      return;
    }
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (!start.touch && moved > MOUSE_SLOP) {
      start.x = e.clientX;
      start.y = e.clientY;
      begin();
    } else if (start.touch && moved > TOUCH_SLOP) {
      start = null; // a swipe: let the page scroll
      cleanup();
    }
  };
  const onUp = (e: PointerEvent) => {
    if (start && e.pointerId === start.id) finish(true);
  };
  const onCancel = (e: PointerEvent) => {
    if (start && e.pointerId === start.id) finish(false);
  };
  // Once a touch drag has begun the page must not scroll; this needs a non-passive listener.
  const onTouchMove = (e: TouchEvent) => {
    if (drag) e.preventDefault();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && drag) finish(false);
  };

  function cleanup() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("touchmove", onTouchMove);
    window.removeEventListener("keydown", onKey);
  }

  opts.root.addEventListener("pointerdown", (e) => {
    if (!opts.enabled() || (e.pointerType === "mouse" && e.button !== 0)) return;
    const pill = (e.target as HTMLElement).closest<HTMLElement>(".pv-book[data-copy]");
    if (!pill || start) return;
    const touch = e.pointerType !== "mouse";
    start = { x: e.clientX, y: e.clientY, pill, id: e.pointerId, touch, timer: 0 };
    if (touch) start.timer = window.setTimeout(begin, PRESS_MS);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("keydown", onKey);
  });
  // A drag ends with a click on the pill; it must not open the book.
  opts.root.addEventListener(
    "click",
    (e) => {
      if (suppressClick) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  opts.root.addEventListener("contextmenu", (e) => {
    if (opts.enabled() && (e.target as HTMLElement).closest(".pv-book")) e.preventDefault();
  });
}
