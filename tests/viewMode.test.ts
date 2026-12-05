import { beforeEach, describe, expect, it } from "vitest";
import { loadViewMode, saveViewMode } from "../src/viewMode";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
});

describe("view mode", () => {
  it("is grid when nothing was saved (new and existing users)", () => {
    expect(loadViewMode()).toBe("grid");
  });
  it("comes back as it was saved", () => {
    saveViewMode("list");
    expect(loadViewMode()).toBe("list");
    saveViewMode("grid");
    expect(loadViewMode()).toBe("grid");
  });
  it("is grid for an unknown stored value", () => {
    store.set("mybooksort.viewMode", "tiles");
    expect(loadViewMode()).toBe("grid");
  });
  it("is grid and does not throw when storage fails", () => {
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    expect(() => saveViewMode("list")).not.toThrow();
    expect(loadViewMode()).toBe("grid");
  });
});
