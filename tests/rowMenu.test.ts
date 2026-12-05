import { describe, expect, it } from "vitest";
import { createMenuGroup, placeMenu, type MenuView } from "../src/rowMenu";

/** A stand-in for one row's button and menu: records aria-expanded, focus and activated items. */
function fakeView(items: string[]) {
  const log: string[] = [];
  const view = {
    expanded: "false",
    focus: "none",
    log,
    setOpen(open: boolean) {
      view.expanded = String(open);
    },
    count: () => items.length,
    focusItem(i: number) {
      view.focus = items[i];
    },
    focusButton() {
      view.focus = "button";
    },
    activate(i: number) {
      log.push(items[i]);
    },
  } satisfies MenuView & Record<string, unknown>;
  return view;
}

const library = ["pin", "edit", "trash"];
const trash = ["restore", "purge"];

describe("row menu", () => {
  it("opens on the first item and sets aria-expanded", () => {
    const g = createMenuGroup<ReturnType<typeof fakeView>>();
    const v = fakeView(library);
    g.toggle(v);
    expect(v.expanded).toBe("true");
    expect(v.focus).toBe("pin");
    expect(g.current()).toBe(v);
  });
  it("toggling again closes it and returns focus to the button", () => {
    const g = createMenuGroup<ReturnType<typeof fakeView>>();
    const v = fakeView(library);
    g.toggle(v);
    g.toggle(v);
    expect(v.expanded).toBe("false");
    expect(v.focus).toBe("button");
    expect(g.current()).toBeNull();
  });
  it("keeps only one menu open", () => {
    const g = createMenuGroup<ReturnType<typeof fakeView>>();
    const a = fakeView(library);
    const b = fakeView(trash);
    g.open(a);
    g.open(b);
    expect(a.expanded).toBe("false");
    expect(b.expanded).toBe("true");
    expect(g.current()).toBe(b);
  });
  it("closes on Escape and on an outside click or scroll, returning focus", () => {
    const g = createMenuGroup<ReturnType<typeof fakeView>>();
    const v = fakeView(library);
    g.open(v);
    expect(g.menuKey("Escape")).toBe(true);
    expect(v.expanded).toBe("false");
    expect(v.focus).toBe("button");
    g.open(v);
    g.close(true); // what the outside-click and scroll handlers call
    expect(v.expanded).toBe("false");
    expect(v.focus).toBe("button");
  });
  it("opens from the button with Enter, Space, ArrowDown (first) and ArrowUp (last)", () => {
    for (const [key, focus] of [["Enter", "pin"], [" ", "pin"], ["ArrowDown", "pin"], ["ArrowUp", "trash"]]) {
      const g = createMenuGroup<ReturnType<typeof fakeView>>();
      const v = fakeView(library);
      expect(g.buttonKey(v, key)).toBe(true);
      expect(v.expanded).toBe("true");
      expect(v.focus).toBe(focus);
    }
    const g = createMenuGroup<ReturnType<typeof fakeView>>();
    expect(g.buttonKey(fakeView(library), "a")).toBe(false);
  });
  it("moves with the arrows (wrapping), Home and End", () => {
    const g = createMenuGroup<ReturnType<typeof fakeView>>();
    const v = fakeView(library);
    g.open(v);
    g.menuKey("ArrowDown");
    expect(v.focus).toBe("edit");
    g.menuKey("ArrowDown");
    g.menuKey("ArrowDown");
    expect(v.focus).toBe("pin");
    g.menuKey("ArrowUp");
    expect(v.focus).toBe("trash");
    g.menuKey("Home");
    expect(v.focus).toBe("pin");
    g.menuKey("End");
    expect(v.focus).toBe("trash");
  });
  it("Enter closes the menu, focuses the button and runs the item", () => {
    const g = createMenuGroup<ReturnType<typeof fakeView>>();
    const v = fakeView(trash);
    g.open(v);
    g.menuKey("ArrowDown");
    expect(g.menuKey("Enter")).toBe(true);
    expect(v.log).toEqual(["purge"]);
    expect(v.expanded).toBe("false");
    expect(v.focus).toBe("button");
  });
  it("Tab closes without taking focus back and lets the browser move on", () => {
    const g = createMenuGroup<ReturnType<typeof fakeView>>();
    const v = fakeView(library);
    g.open(v);
    expect(g.menuKey("Tab")).toBe(false);
    expect(v.expanded).toBe("false");
    expect(v.focus).toBe("pin");
  });
  it("ignores menu keys when nothing is open", () => {
    const g = createMenuGroup<ReturnType<typeof fakeView>>();
    expect(g.menuKey("ArrowDown")).toBe(false);
    expect(g.menuKey("Escape")).toBe(false);
  });
});

describe("placeMenu", () => {
  const btn = { top: 100, bottom: 144, left: 300, right: 344 };
  it("goes below, right-aligned to the button", () => {
    expect(placeMenu(btn, 160, 150, 1000, 800)).toEqual({ left: 184, top: 148 });
  });
  it("goes above when there is no room below", () => {
    const low = { top: 700, bottom: 744, left: 300, right: 344 };
    expect(placeMenu(low, 160, 150, 1000, 800)).toEqual({ left: 184, top: 546 });
  });
  it("stays inside the screen", () => {
    expect(placeMenu({ top: 100, bottom: 144, left: 0, right: 44 }, 160, 150, 390, 800).left).toBe(8);
  });
});
