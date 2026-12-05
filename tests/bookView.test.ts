import { describe, expect, it } from "vitest";
import { bookViewFields } from "../src/bookView";

const base = { title: "Dune", author: "Frank Herbert", publisher: "Ace", tags: ["sf"], description: "Spice.", format: "physical" };

describe("bookViewFields", () => {
  it("shows every filled field", () => {
    expect(bookViewFields(base)).toEqual({
      formatKey: "format.physical",
      title: "Dune",
      author: "Frank Herbert",
      publisher: "Ace",
      tags: ["sf"],
      description: "Spice.",
    });
  });

  it("marks a blank author as unknown (stored as an empty string)", () => {
    expect(bookViewFields({ ...base, author: "" }).author).toBeNull();
    expect(bookViewFields({ ...base, author: "   " }).author).toBeNull();
  });

  it("leaves out empty optional rows", () => {
    const v = bookViewFields({ ...base, publisher: "", description: " ", tags: [], format: "" });
    expect(v.publisher).toBeNull();
    expect(v.description).toBeNull();
    expect(v.tags).toEqual([]);
    expect(v.formatKey).toBeNull();
  });

  it("keeps hidden tags visible", () => {
    expect(bookViewFields({ ...base, tags: ["loc:1F/A/1-1", "sf", "status:pinned"] }).tags).toEqual(["loc:1F/A/1-1", "sf", "status:pinned"]);
  });

  it("has no format line for an unknown format value", () => {
    expect(bookViewFields({ ...base, format: "scroll" }).formatKey).toBeNull();
  });
});
