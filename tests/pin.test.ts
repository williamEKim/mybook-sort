import { describe, expect, it } from "vitest";
import { PIN_TAG, isHiddenTag, isPinned, withPin } from "../src/pin";

describe("pin tag", () => {
  it("knows a pinned book, whatever the case", () => {
    expect(isPinned({ tags: ["a", "Status:Pinned"] })).toBe(true);
    expect(isPinned({ tags: ["a", "status:pinned-ish"] })).toBe(false);
    expect(isPinned({ tags: [] })).toBe(false);
  });

  it("adds the tag once and removes it, keeping the others in order", () => {
    expect(withPin(["a", "b"], true)).toEqual(["a", "b", PIN_TAG]);
    expect(withPin(["a", PIN_TAG, "b"], true)).toEqual(["a", "b", PIN_TAG]);
    expect(withPin(["a", PIN_TAG, "b"], false)).toEqual(["a", "b"]);
    expect(withPin(["a"], false)).toEqual(["a"]);
  });

  it("hides place and status tags only", () => {
    expect(isHiddenTag("loc:1F/A/1-1")).toBe(true);
    expect(isHiddenTag("status:pinned")).toBe(true);
    expect(isHiddenTag("status:read")).toBe(true);
    expect(isHiddenTag("philosophy")).toBe(false);
    expect(isHiddenTag("statuses")).toBe(false);
  });
});
