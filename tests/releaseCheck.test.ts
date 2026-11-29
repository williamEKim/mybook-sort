import { describe, expect, it } from "vitest";
import { isNewer, parseVersion } from "../src/releaseCheck";

describe("release version comparison", () => {
  it("parses plain and v-prefixed versions", () => {
    expect(parseVersion("0.3.2")).toEqual([0, 3, 2]);
    expect(parseVersion("v1.10.0")).toEqual([1, 10, 0]);
    expect(parseVersion("0.4.0-beta.1")).toEqual([0, 4, 0]);
    expect(parseVersion("dev")).toBeNull();
    expect(parseVersion("1.2")).toBeNull();
  });
  it("compares numerically, not as text", () => {
    expect(isNewer("0.3.10", "0.3.9")).toBe(true);
    expect(isNewer("0.4.0", "0.3.99")).toBe(true);
    expect(isNewer("1.0.0", "0.9.9")).toBe(true);
    expect(isNewer("0.3.2", "0.3.2")).toBe(false);
    expect(isNewer("0.3.1", "0.3.2")).toBe(false);
  });
  it("never nags on unparseable versions", () => {
    expect(isNewer("garbage", "0.3.2")).toBe(false);
    expect(isNewer("0.3.2", "dev")).toBe(false);
  });
});
