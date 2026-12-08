// .sr-only is position:absolute. Without a positioned ancestor, the list rows' sr-only labels escape #main's scroll box
// and stretch the document's scrollHeight to the list's length (iPhone diagnosis: 12951 vs innerHeight 793), so the
// whole page scrolls. `#main { position: relative }` keeps #main their containing block.
// Limit: happy-dom has no layout, so this only guards that #main rule (position: relative and no other position).
// It cannot show that the document stops scrolling; the device check in docs/maintainers.md 6.2 is the real test.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

describe("#main containing block", () => {
  it("the plain #main rule sets position: relative", () => {
    // only rules whose selector is exactly `#main` (not `#main:has(...)` or `#app.selecting #main`); a media query
    // may add another one for padding, so: one of them is relative and none sets another position
    const rules = [...css.matchAll(/(?:^|\}|\*\/)\s*#main\s*\{([^}]*)\}/gm)].map((m) => m[1]);
    const positions = rules.flatMap((r) => [...r.matchAll(/(?:^|[;\s])position\s*:\s*([\w-]+)/g)].map((m) => m[1]));
    expect(positions).toEqual(["relative"]);
  });
});
