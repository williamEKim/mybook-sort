import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_PALETTE, PALETTES, PALETTE_VARS } from "../src/palettes";

type Vars = Record<string, string>;

function parse(file: URL): Record<string, Vars> {
  const css = readFileSync(file, "utf8");
  const out: Record<string, Vars> = {};
  for (const m of css.matchAll(/:root\[data-palette="([\w-]+)"\]\[data-mode="(light|dark)"\]\s*\{([^}]*)\}/g)) {
    const vars: Vars = {};
    for (const d of m[3].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[d[1]] = d[2].trim();
    out[`${m[1]}/${m[2]}`] = vars;
  }
  return out;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// fg drawn at `alpha` over an opaque bg, as a #rrggbb colour
function blend(fg: string, bg: string, alpha: number): string {
  const ch = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const b = ch(bg);
  return "#" + ch(fg).map((c, i) => Math.round(c * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("");
}

const dirs = [new URL("../src/palettes/", import.meta.url), new URL("../legacy/palettes/", import.meta.url)];

describe("palettes", () => {
  it("registry and src/palettes/*.css agree, and the default exists", () => {
    const files = readdirSync(dirs[0]).filter((f) => f.endsWith(".css")).map((f) => f.replace(/\.css$/, "")).sort();
    expect(PALETTES.map((p) => p.id).sort()).toEqual(files);
    expect(PALETTES.some((p) => p.id === DEFAULT_PALETTE)).toBe(true);
  });

  it("every registered palette has a translated name", () => {
    for (const f of readdirSync(new URL("../src/locales/", import.meta.url))) {
      const d = JSON.parse(readFileSync(new URL(`../src/locales/${f}`, import.meta.url), "utf8"));
      for (const p of PALETTES) expect(d[p.nameKey], `${f}: ${p.nameKey}`).toBeTypeOf("string");
    }
  });

  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".css"))) {
      const sets = parse(new URL(f, dir));
      const label = `${dir.pathname.includes("legacy") ? "legacy/" : ""}${f}`;
      it(`${label} defines light and dark with every variable`, () => {
        expect(Object.keys(sets).map((k) => k.split("/")[1]).sort()).toEqual(["dark", "light"]);
        for (const [k, vars] of Object.entries(sets)) for (const v of PALETTE_VARS) expect(vars[v], `${k} ${v}`).toBeTruthy();
      });
      for (const [k, v] of Object.entries(sets)) {
        // Legacy colours are kept as they were, so only the live palettes must meet the contrast bar.
        if (dir === dirs[1]) continue;
        it(`${label} ${k} has readable text (WCAG AA 4.5:1)`, () => {
          const pairs: [string, string][] = [
            ["--text", "--bg"], ["--text", "--panel"], ["--muted", "--bg"], ["--muted", "--panel"],
            ["--text", "--raised"], ["--muted", "--raised"],
            ["--text", "--side"], ["--muted", "--side"], ["--sel-text", "--sel"], ["--danger", "--danger-bg"],
            ["--accent-text", "--accent"], ["--danger", "--panel"], ["--accent-text", "--mark"], ["--text", "--chip"], ["--text", "--field"], ["--muted", "--field"],
            ["--toast-text", "--toast-bg"], ["--toast-action", "--toast-bg"],
            ["--warn", "--bg"], ["--warn", "--panel"], ["--warn", "--raised"], ["--warn", "--side"], ["--warn", "--field"],
            ["--warn", "--warn-bg"], ["--text", "--warn-bg"],
          ];
          for (const [fg, bg] of pairs) expect(contrast(v[fg], v[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
        });
        // Non-text contrast (WCAG 1.4.11) only for the input edge; decorative --border stays faint on purpose.
        it(`${label} ${k} has a visible input border (3:1)`, () => {
          for (const bg of ["--bg", "--panel", "--raised"]) expect(contrast(v["--border-strong"], v[bg]), `--border-strong on ${bg}`).toBeGreaterThanOrEqual(3);
        });
        // The focus ring can land on any surface, so check every background it may sit on.
        it(`${label} ${k} has a visible focus ring (3:1)`, () => {
          for (const bg of ["--bg", "--panel", "--raised", "--side", "--field"]) expect(contrast(v["--focus"], v[bg]), `--focus on ${bg}`).toBeGreaterThanOrEqual(3);
        });
        // styles.css draws the ring as --focus mixed with transparent; check the blended colour on each surface.
        it(`${label} ${k} has a visible softened focus ring (3:1)`, () => {
          const styles = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
          const m = styles.match(/--focus-ring:\s*color-mix\(in srgb, var\(--focus\) (\d+(?:\.\d+)?)%, transparent\);/);
          expect(m, "--focus-ring definition").not.toBeNull();
          const alpha = Number(m![1]) / 100;
          for (const bg of ["--bg", "--panel", "--raised", "--side", "--field"]) {
            expect(contrast(blend(v["--focus"], v[bg], alpha), v[bg]), `--focus-ring on ${bg}`).toBeGreaterThanOrEqual(3);
          }
        });
        it(`${label} ${k} has a visible pin marker (3:1)`, () => {
          for (const bg of ["--bg", "--panel"]) expect(contrast(v["--pin"], v[bg]), `--pin on ${bg}`).toBeGreaterThanOrEqual(3);
        });
      }
    }
  }
});
