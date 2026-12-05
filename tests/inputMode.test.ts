import { describe, expect, it } from "vitest";
import { nextInputMode } from "../src/inputMode";

describe("nextInputMode", () => {
  it("switches to pointer on pointerdown", () => {
    expect(nextInputMode({ type: "pointerdown" })).toBe("pointer");
  });

  it("switches to keyboard on navigation keys", () => {
    for (const key of ["Tab", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]) {
      expect(nextInputMode({ type: "keydown", key }), key).toBe("keyboard");
    }
  });

  it("keeps the mode for typing, Enter, Space and modifiers", () => {
    for (const key of ["a", "ㄱ", "Enter", " ", "Shift", "Meta", "Control", "Alt", "Backspace", "Unidentified"]) {
      expect(nextInputMode({ type: "keydown", key }), key).toBeNull();
    }
    expect(nextInputMode({ type: "keydown" })).toBeNull();
  });

  it("ignores other events", () => {
    expect(nextInputMode({ type: "keyup", key: "Tab" })).toBeNull();
    expect(nextInputMode({ type: "focus" })).toBeNull();
  });
});
