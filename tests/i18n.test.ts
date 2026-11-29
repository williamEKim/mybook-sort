import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = new URL("../src/locales/", import.meta.url);
const load = (f: string): Record<string, string> => JSON.parse(readFileSync(new URL(f, dir), "utf8"));
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const en = load("en.json");

describe("locales", () => {
  for (const f of files) {
    it(`${f} has every English key, the same placeholders and a _name`, () => {
      const d = load(f);
      expect(d._name, "missing _name").toBeTruthy();
      for (const [k, v] of Object.entries(en)) {
        expect(d[k], `missing key ${k}`).toBeTypeOf("string");
        const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
        expect(ph(d[k]), `placeholders differ for ${k}`).toBe(ph(v));
      }
      for (const k of Object.keys(d)) expect(en[k], `unknown key ${k}`).toBeDefined();
    });
  }
});
