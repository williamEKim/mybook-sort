import { describe, expect, it, vi } from "vitest";
import { copyTextWith, selectionBlocksCopy } from "../src/copyMenu";

describe("copyTextWith", () => {
  it("uses the fallback synchronously when there is no clipboard API (insecure context)", async () => {
    const fallback = vi.fn(() => true);
    const result = copyTextWith("Dune", { clipboard: undefined, fallback });
    // called before any await: still inside the user's gesture
    expect(fallback).toHaveBeenCalledWith("Dune");
    expect(await result).toBe(true);
  });

  it("uses the clipboard API when it works, without the fallback", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const fallback = vi.fn(() => true);
    expect(await copyTextWith("Dune", { clipboard: { writeText }, fallback })).toBe(true);
    expect(writeText).toHaveBeenCalledWith("Dune");
    expect(fallback).not.toHaveBeenCalled();
  });

  it("falls back when the clipboard API rejects", async () => {
    const fallback = vi.fn(() => true);
    const writeText = () => Promise.reject(new Error("denied"));
    expect(await copyTextWith("Dune", { clipboard: { writeText }, fallback })).toBe(true);
    expect(fallback).toHaveBeenCalledWith("Dune");
  });

  it("falls back synchronously when the clipboard API throws", async () => {
    const fallback = vi.fn(() => true);
    const writeText = (): Promise<void> => {
      throw new Error("no");
    };
    const result = copyTextWith("Dune", { clipboard: { writeText }, fallback });
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(await result).toBe(true);
  });

  it("reports failure when both ways fail", async () => {
    expect(await copyTextWith("Dune", { clipboard: null, fallback: () => false })).toBe(false);
    expect(await copyTextWith("Dune", { clipboard: { writeText: () => Promise.reject(new Error("x")) }, fallback: () => false })).toBe(false);
  });
});

describe("selectionBlocksCopy", () => {
  it("copies when nothing is selected", () => {
    expect(selectionBlocksCopy("", false)).toBe(false);
    expect(selectionBlocksCopy("", true)).toBe(false);
  });
  it("does not copy while text in the box is selected", () => {
    expect(selectionBlocksCopy("Dun", true)).toBe(true);
  });
  it("ignores a selection outside the box", () => {
    expect(selectionBlocksCopy("other", false)).toBe(false);
  });
});
