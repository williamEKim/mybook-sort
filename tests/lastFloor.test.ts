import { beforeEach, describe, expect, it } from "vitest";
import { preferredFloor, rememberFloor } from "../src/lastFloor";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
});

describe("preferredFloor", () => {
  it("is the only floor when there is just one", () => {
    expect(preferredFloor(["a"])).toBe("a");
  });
  it("is the floor used last when it still exists", () => {
    rememberFloor("b");
    expect(preferredFloor(["a", "b"])).toBe("b");
  });
  it("is empty when the remembered floor is gone or nothing was remembered", () => {
    expect(preferredFloor(["a", "b"])).toBe("");
    rememberFloor("x");
    expect(preferredFloor(["a", "b"])).toBe("");
    expect(preferredFloor([])).toBe("");
  });
  it("ignores an empty id", () => {
    rememberFloor("b");
    rememberFloor("");
    expect(preferredFloor(["a", "b"])).toBe("b");
  });
});
