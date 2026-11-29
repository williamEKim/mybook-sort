// Tiny i18n layer. To add a language, drop a `src/locales/<code>.json` file next to en.json
// (copy en.json, translate the values, set "_name" to the language's own name). It is
// discovered automatically; missing keys fall back to English.

type Dict = Record<string, string>;

const modules = import.meta.glob<{ default: Dict }>("./locales/*.json", { eager: true });
const dictionaries: Record<string, Dict> = {};
for (const [path, mod] of Object.entries(modules)) {
  const code = path.match(/\/([^/]+)\.json$/)?.[1];
  if (code) dictionaries[code] = mod.default;
}

const FALLBACK = "en";
const STORAGE_KEY = "mybooksort.lang";

export interface LangInfo {
  code: string;
  name: string;
}

export const languages: LangInfo[] = Object.entries(dictionaries)
  .map(([code, d]) => ({ code, name: d._name ?? code }))
  .sort((a, b) => (a.code === FALLBACK ? -1 : b.code === FALLBACK ? 1 : a.code.localeCompare(b.code)));

/** `"auto"` or a language code. */
export function getLanguagePreference(): string {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v && (v === "auto" || dictionaries[v])) return v;
  } catch {
    /* storage unavailable */
  }
  return "auto";
}

export function resolveLanguage(pref: string, systemLocales: readonly string[] = navigator.languages ?? []): string {
  if (pref !== "auto" && dictionaries[pref]) return pref;
  for (const loc of systemLocales) {
    const base = loc.toLowerCase().split("-")[0];
    if (dictionaries[base]) return base;
  }
  return FALLBACK;
}

let current = resolveLanguage(getLanguagePreference());

export function currentLanguage(): string {
  return current;
}

export function setLanguagePreference(pref: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    /* storage unavailable: the choice just won't persist */
  }
  current = resolveLanguage(pref);
  document.documentElement.lang = current;
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const raw = dictionaries[current]?.[key] ?? dictionaries[FALLBACK]?.[key] ?? key;
  return vars ? raw.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : raw;
}

/** Fills `data-i18n`, `data-i18n-placeholder`, `data-i18n-title` and `data-i18n-aria` attributes. */
export function applyStaticTranslations(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n!)));
  root
    .querySelectorAll<HTMLInputElement>("[data-i18n-placeholder]")
    .forEach((el) => (el.placeholder = t(el.dataset.i18nPlaceholder!)));
  root.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((el) => (el.title = t(el.dataset.i18nTitle!)));
  root
    .querySelectorAll<HTMLElement>("[data-i18n-aria]")
    .forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria!)));
}
