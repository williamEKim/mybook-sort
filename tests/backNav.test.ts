import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBackHandler, decideBack, EXIT_WINDOW_MS } from "../src/backNav";

const base = { dialogOpen: false, selecting: false, view: "library", armed: false };

describe("decideBack", () => {
  it("closes an open window first, whatever else is going on", () => {
    expect(decideBack({ ...base, dialogOpen: true, selecting: true, view: "trash", armed: true })).toBe("closeDialog");
  });
  it("closes the menu drawer after windows and before selection", () => {
    expect(decideBack({ ...base, dialogOpen: true, drawerOpen: true })).toBe("closeDialog");
    expect(decideBack({ ...base, drawerOpen: true, selecting: true, view: "trash" })).toBe("closeDrawer");
  });
  it("leaves selection mode before changing view", () => {
    expect(decideBack({ ...base, selecting: true, view: "places" })).toBe("exitSelection");
  });
  it("returns from another tab to the library", () => {
    expect(decideBack({ ...base, view: "places" })).toBe("toLibrary");
    expect(decideBack({ ...base, view: "trash" })).toBe("toLibrary");
  });
  it("needs two presses at the library to exit", () => {
    expect(decideBack(base)).toBe("armExit");
    expect(decideBack({ ...base, armed: true })).toBe("exit");
  });
});

describe("createBackHandler", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function make(over: Partial<{ dialogOpen: boolean; selecting: boolean; view: string }> = {}) {
    const calls: string[] = [];
    const st = { dialogOpen: false, selecting: false, view: "library", ...over };
    const handle = createBackHandler({
      state: () => st,
      closeTopDialog: () => calls.push("close"),
      exitSelection: () => calls.push("select"),
      toLibrary: () => calls.push("library"),
      hint: () => calls.push("hint"),
    });
    return { handle, calls, st };
  }

  it("handles window, selection and tab presses without exiting", () => {
    const { handle, calls, st } = make({ dialogOpen: true });
    expect(handle()).toBe("handled");
    st.dialogOpen = false;
    st.selecting = true;
    expect(handle()).toBe("handled");
    st.selecting = false;
    st.view = "places";
    expect(handle()).toBe("handled");
    expect(calls).toEqual(["close", "select", "library"]);
  });

  it("closes the drawer without exiting", () => {
    const calls: string[] = [];
    const handle = createBackHandler({
      state: () => ({ dialogOpen: false, drawerOpen: true, selecting: false, view: "library" }),
      closeTopDialog: () => calls.push("close"),
      closeDrawer: () => calls.push("drawer"),
      exitSelection: () => calls.push("select"),
      toLibrary: () => calls.push("library"),
      hint: () => calls.push("hint"),
    });
    expect(handle()).toBe("handled");
    expect(calls).toEqual(["drawer"]);
  });

  it("exits on the second press within two seconds, not on the first", () => {
    const { handle, calls } = make();
    expect(handle()).toBe("handled");
    expect(calls).toEqual(["hint"]);
    vi.advanceTimersByTime(EXIT_WINDOW_MS - 1);
    expect(handle()).toBe("exit");
  });

  it("asks again after the two seconds have passed", () => {
    const { handle, calls } = make();
    handle();
    vi.advanceTimersByTime(EXIT_WINDOW_MS + 1);
    expect(handle()).toBe("handled");
    expect(calls).toEqual(["hint", "hint"]);
  });
});