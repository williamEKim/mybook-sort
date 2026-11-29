// Custom dropdown that replaces the look of native <select> elements.
//
// The browser's own pop-up list is drawn by the operating system and cannot be styled, so each
// <select> stays in the DOM (hidden) as the source of truth and a styled button + list is shown
// instead. Existing code keeps working unchanged: setting `select.value`, rebuilding its options,
// toggling `hidden`/`disabled` and listening for "change" all behave as before.

let openInstance: { close: () => void } | null = null;

const nativeValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!;

export function enhanceSelect(select: HTMLSelectElement): void {
  if (select.dataset.enhanced) return;
  select.dataset.enhanced = "1";

  const wrap = document.createElement("div");
  wrap.className = "dd";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "dd-btn";
  btn.id = `${select.id || "dd"}-btn`;
  btn.setAttribute("aria-haspopup", "listbox");
  btn.setAttribute("aria-expanded", "false");
  const label = document.createElement("span");
  label.className = "dd-label";
  btn.append(label);
  const list = document.createElement("ul");
  list.className = "dd-list";
  list.setAttribute("role", "listbox");
  list.id = `${btn.id}-list`;
  list.hidden = true;

  select.before(wrap);
  wrap.append(btn, select, list);
  select.classList.add("dd-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  btn.setAttribute("aria-controls", list.id);
  if (select.id) {
    document.querySelectorAll<HTMLLabelElement>(`label[for="${select.id}"]`).forEach((l) => (l.htmlFor = btn.id));
    list.setAttribute("aria-labelledby", btn.id);
  }

  let active = -1;
  let typed = "";
  let typedTimer: number | undefined;
  const isOpen = () => !list.hidden;
  const options = () => Array.from(select.options);

  function sync(): void {
    const sel = select.selectedOptions[0];
    label.textContent = sel?.textContent ?? "";
    wrap.hidden = select.hidden;
    btn.disabled = select.disabled;
  }

  function renderList(): void {
    list.textContent = "";
    options().forEach((o, i) => {
      const li = document.createElement("li");
      li.className = "dd-opt";
      li.id = `${list.id}-${i}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(o.selected));
      li.dataset.index = String(i);
      li.textContent = o.textContent;
      if (o.disabled) li.setAttribute("aria-disabled", "true");
      list.append(li);
    });
  }

  function setActive(i: number): void {
    const items = list.children;
    if (!items.length) return;
    active = Math.max(0, Math.min(items.length - 1, i));
    for (const el of Array.from(items)) el.classList.remove("active");
    const el = items[active] as HTMLElement;
    el.classList.add("active");
    el.scrollIntoView({ block: "nearest" });
    btn.setAttribute("aria-activedescendant", el.id);
  }

  function place(): void {
    const r = btn.getBoundingClientRect();
    list.style.minWidth = `${r.width}px`;
    list.style.maxHeight = "";
    const natural = Math.min(list.scrollHeight + 2, 340);
    const below = window.innerHeight - r.bottom - 10;
    const above = r.top - 10;
    const up = below < Math.min(natural, 180) && above > below;
    const maxH = Math.max(110, Math.min(340, up ? above : below));
    list.style.maxHeight = `${maxH}px`;
    const h = Math.min(natural, maxH);
    const w = list.offsetWidth;
    list.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
    list.style.top = `${up ? r.top - h - 4 : r.bottom + 4}px`;
  }

  function open(): void {
    if (isOpen() || btn.disabled) return;
    openInstance?.close();
    renderList();
    list.hidden = false;
    place();
    btn.setAttribute("aria-expanded", "true");
    setActive(select.selectedIndex);
    openInstance = { close };
    document.addEventListener("pointerdown", onOutside, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
  }

  function close(): void {
    if (!isOpen()) return;
    list.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    btn.removeAttribute("aria-activedescendant");
    document.removeEventListener("pointerdown", onOutside, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", close);
    if (openInstance?.close === close) openInstance = null;
  }

  function onOutside(e: Event): void {
    if (!wrap.contains(e.target as Node)) close();
  }
  function onScroll(e: Event): void {
    if (e.target !== list) close();
  }

  function choose(i: number): void {
    const o = options()[i];
    if (!o || o.disabled) return;
    const changed = select.selectedIndex !== i;
    nativeValue.set!.call(select, o.value);
    sync();
    close();
    btn.focus();
    if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  btn.addEventListener("click", () => (isOpen() ? close() : open()));
  btn.addEventListener("focusout", () => close());
  list.addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus on the button
  list.addEventListener("click", (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>(".dd-opt");
    if (li) choose(Number(li.dataset.index));
  });
  list.addEventListener("pointermove", (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>(".dd-opt");
    if (li && Number(li.dataset.index) !== active) setActive(Number(li.dataset.index));
  });

  btn.addEventListener("keydown", (e) => {
    const n = options().length;
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp":
        e.preventDefault();
        if (!isOpen()) open();
        else setActive(active + (e.key === "ArrowDown" ? 1 : -1));
        return;
      case "Home":
      case "End":
        if (isOpen()) {
          e.preventDefault();
          setActive(e.key === "Home" ? 0 : n - 1);
        }
        return;
      case "Enter":
      case " ":
        e.preventDefault();
        if (isOpen()) choose(active);
        else open();
        return;
      case "Tab":
        close();
        return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      typed += e.key.toLowerCase();
      window.clearTimeout(typedTimer);
      typedTimer = window.setTimeout(() => (typed = ""), 700);
      const opts = options();
      const start = isOpen() ? active : select.selectedIndex;
      const order = [...opts.keys()].map((k) => (k + (typed.length > 1 ? start : start + 1)) % opts.length);
      const hit = order.find((k) => (opts[k].textContent ?? "").toLowerCase().startsWith(typed));
      if (hit !== undefined) {
        if (!isOpen()) open();
        setActive(hit);
      }
    }
  });

  // Keep the button in step with programmatic changes made to the hidden <select>.
  Object.defineProperty(select, "value", {
    configurable: true,
    get() {
      return nativeValue.get!.call(this);
    },
    set(v: string) {
      nativeValue.set!.call(this, v);
      sync();
    },
  });
  new MutationObserver(sync).observe(select, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["hidden", "disabled", "selected"],
  });
  select.addEventListener("change", sync);
  sync();
}

export function enhanceAllSelects(root: ParentNode = document): void {
  root.querySelectorAll<HTMLSelectElement>("select").forEach(enhanceSelect);
}

// Escape should close an open list first, not the dialog it sits in.
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && openInstance) {
      e.preventDefault();
      e.stopPropagation();
      openInstance.close();
    }
  },
  true,
);
document.addEventListener("cancel", (e) => openInstance && e.preventDefault(), true);
