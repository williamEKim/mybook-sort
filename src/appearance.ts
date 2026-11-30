// Appearance preferences: colour mode (system/light/dark), palette and text size.
// Stored in localStorage like the language, applied as attributes on <html>:
//   data-mode="light|dark" (already resolved), data-palette="<id>", data-size="small|medium|large".
// Palette CSS lives in src/palettes/*.css; Vite bundles every file there.

import { DEFAULT_PALETTE, PALETTES } from "./palettes";

const paletteCss = import.meta.glob("./palettes/*.css", { eager: true });
void paletteCss;

export type ModePref = "system" | "light" | "dark";
export type TextSize = "small" | "medium" | "large";

export const MODES: readonly ModePref[] = ["system", "light", "dark"];
export const TEXT_SIZES: readonly TextSize[] = ["small", "medium", "large"];

const KEYS = { mode: "mybooksort.mode", palette: "mybooksort.palette", size: "mybooksort.textSize" } as const;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: the choice just won't persist */
  }
}

export function getModePreference(): ModePref {
  const v = read(KEYS.mode);
  return MODES.includes(v as ModePref) ? (v as ModePref) : "system";
}
export function getPalette(): string {
  const v = read(KEYS.palette);
  return PALETTES.some((p) => p.id === v) ? (v as string) : DEFAULT_PALETTE;
}
export function getTextSize(): TextSize {
  const v = read(KEYS.size);
  return TEXT_SIZES.includes(v as TextSize) ? (v as TextSize) : "small";
}

const darkQuery = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;

function resolveMode(pref: ModePref): "light" | "dark" {
  if (pref === "system") return darkQuery?.matches ? "dark" : "light";
  return pref;
}

export function applyAppearance(): void {
  const root = document.documentElement;
  const mode = resolveMode(getModePreference());
  root.dataset.mode = mode;
  root.dataset.palette = getPalette();
  root.dataset.size = getTextSize();
  root.style.colorScheme = mode;
  syncAndroidSystemBars(mode);
  syncThemeColor();
}

/** Browser/PWA build: colour the browser/status bar like the app background (the meta tag only exists there). */
function syncThemeColor(): void {
  if (typeof document === "undefined") return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const bg = meta ? getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() : "";
  if (meta && bg) meta.content = bg;
}
if (typeof window !== "undefined") window.addEventListener("load", syncThemeColor, { once: true });

/** Android shell only: keep status/navigation bar icons readable against the app's own background. */
function syncAndroidSystemBars(mode: "light" | "dark"): void {
  if (typeof window === "undefined") return;
  try {
    (window as unknown as { MybooksortAndroid?: { setDarkBackground(dark: boolean): void } }).MybooksortAndroid?.setDarkBackground(mode === "dark");
  } catch {
    /* not running inside the Android shell */
  }
}

export function setModePreference(v: ModePref): void {
  write(KEYS.mode, v);
  applyAppearance();
}
export function setPalette(id: string): void {
  write(KEYS.palette, id);
  applyAppearance();
}
export function setTextSize(v: TextSize): void {
  write(KEYS.size, v);
  applyAppearance();
}

// Apply immediately on import so the first paint already has the right colours, and follow the
// operating system while the preference is "system".
applyAppearance();
darkQuery?.addEventListener("change", () => {
  if (getModePreference() === "system") applyAppearance();
});
