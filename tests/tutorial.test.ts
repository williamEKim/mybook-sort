import { beforeEach, describe, expect, it } from "vitest";
import { getShowNextTime, setShowNextTime, shouldAutoShowTutorial } from "../src/tutorial";

const KEY = "mybooksort.tutorial";
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
});

describe("shouldAutoShowTutorial", () => {
  it("opens for a new user with no saved value and no records", () => {
    expect(shouldAutoShowTutorial(0)).toBe(true);
  });
  it("stays closed for an existing user with no saved value, and saves nothing", () => {
    expect(shouldAutoShowTutorial(1)).toBe(false);
    expect(shouldAutoShowTutorial(500)).toBe(false);
    expect(store.has(KEY)).toBe(false);
  });
  it("always opens when the user kept 'show next time' checked", () => {
    store.set(KEY, "1");
    expect(shouldAutoShowTutorial(0)).toBe(true);
    expect(shouldAutoShowTutorial(500)).toBe(true);
  });
  it("never opens when the user unchecked it", () => {
    store.set(KEY, "0");
    expect(shouldAutoShowTutorial(0)).toBe(false);
    expect(shouldAutoShowTutorial(500)).toBe(false);
  });
  it("treats an unknown value like no value", () => {
    store.set(KEY, "yes");
    expect(shouldAutoShowTutorial(0)).toBe(true);
    expect(shouldAutoShowTutorial(3)).toBe(false);
  });
  it("follows the checkbox once it is saved", () => {
    setShowNextTime(false);
    expect(shouldAutoShowTutorial(0)).toBe(false);
    setShowNextTime(true);
    expect(shouldAutoShowTutorial(3)).toBe(true);
  });
});

describe("getShowNextTime", () => {
  it("is unchecked when nothing is saved", () => {
    expect(getShowNextTime()).toBe(false);
  });
  it("follows the saved value", () => {
    store.set(KEY, "1");
    expect(getShowNextTime()).toBe(true);
    store.set(KEY, "0");
    expect(getShowNextTime()).toBe(false);
  });
  it("is unchecked for an unknown value", () => {
    store.set(KEY, "yes");
    expect(getShowNextTime()).toBe(false);
  });
  it("closing the first automatic showing unchanged saves '0' and stops it", () => {
    expect(shouldAutoShowTutorial(0)).toBe(true);
    setShowNextTime(getShowNextTime()); // what the dialog does on close with the box left as shown
    expect(store.get(KEY)).toBe("0");
    expect(shouldAutoShowTutorial(0)).toBe(false);
  });
});

describe("when storage is unavailable", () => {
  beforeEach(() => {
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
  });
  it("reads as no value and ignores writes", () => {
    expect(shouldAutoShowTutorial(0)).toBe(true);
    expect(shouldAutoShowTutorial(2)).toBe(false);
    expect(getShowNextTime()).toBe(false);
    expect(() => setShowNextTime(false)).not.toThrow();
  });
});
