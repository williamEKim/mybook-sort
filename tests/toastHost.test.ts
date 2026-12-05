import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pickToastHost } from "../src/toastHost";
import { joinMessage, layoutSavedMessage } from "../src/layoutDialog";

describe("pickToastHost", () => {
  const home = "app";
  it("stays home with no open dialog", () => {
    expect(pickToastHost(null, [], home)).toBe(home);
  });
  it("goes into the one open dialog", () => {
    expect(pickToastHost("layout", ["layout"], home)).toBe("layout");
    expect(pickToastHost(null, ["layout"], home)).toBe("layout");
  });
  it("picks the dialog holding focus when dialogs are nested", () => {
    // the confirm dialog comes first in the DOM but is the top modal
    expect(pickToastHost("settings", ["confirm", "settings"], home)).toBe("settings");
    expect(pickToastHost("confirm", ["confirm", "settings"], home)).toBe("confirm");
  });
  it("falls back to the last open dialog when focus is not in one", () => {
    expect(pickToastHost(null, ["settings", "layout"], home)).toBe("layout");
  });
  it("ignores a focused dialog that is no longer open", () => {
    expect(pickToastHost("layout", ["settings"], home)).toBe("settings");
    expect(pickToastHost("layout", [], home)).toBe(home);
  });
});

describe("layoutSavedMessage", () => {
  const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key}:${JSON.stringify(vars)}` : key);
  it("says saved", () => {
    expect(layoutSavedMessage(t, 0)).toBe("layout.saved");
  });
  it("adds how many copies lost their place", () => {
    expect(layoutSavedMessage(t, 3)).toBe('layout.saved settings.backup.cleared:{"cleared":3}');
  });
  it("has no space at either end, with or without the cleared part", () => {
    const real = (key: string, vars?: Record<string, string | number>) => (key === "layout.saved" ? "저장되었습니다" : `소장본 ${vars?.cleared}개`);
    for (const n of [0, 2]) {
      const m = layoutSavedMessage(real, n);
      expect(m).toBe(m.trim());
      expect(m).not.toMatch(/\s{2}/);
    }
    expect(layoutSavedMessage(real, 2)).toBe("저장되었습니다 소장본 2개");
  });
  it("joinMessage keeps only non-empty parts, one space apart", () => {
    expect(joinMessage("a", "", "  ", " b ")).toBe("a b");
    expect(joinMessage("", "Saved")).toBe("Saved");
    expect(joinMessage()).toBe("");
  });
  it("uses the agreed wording in both languages", () => {
    const load = (f: string) => JSON.parse(readFileSync(new URL(`../src/locales/${f}`, import.meta.url), "utf8"));
    expect(load("ko.json")["layout.saved"]).toBe("저장되었습니다");
    expect(load("en.json")["layout.saved"]).toBe("Saved");
  });
});
