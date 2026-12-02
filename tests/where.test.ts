import { describe, expect, it } from "vitest";
import { copyLetter } from "../src/where";

describe("copyLetter", () => {
  it("runs A..Z and then falls back to numbers", () => {
    expect(copyLetter(0)).toBe("A");
    expect(copyLetter(2)).toBe("C");
    expect(copyLetter(25)).toBe("Z");
    expect(copyLetter(26)).toBe("27");
  });
});
