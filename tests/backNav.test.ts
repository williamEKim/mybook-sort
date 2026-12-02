import { describe, expect, it } from "vitest";
import { decideBack } from "../src/backNav";

const base = { dialogOpen: false, selecting: false, view: "library", armed: false };

describe("decideBack", () => {
  it("closes an open window first, whatever else is going on", () => {
    expect(decideBack({ ...base, dialogOpen: true, selecting: true, view: "trash", armed: true })).toBe("closeDialog");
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
