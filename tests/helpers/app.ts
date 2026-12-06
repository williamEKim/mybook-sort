// Starts the real app (src/main.ts) in a happy-dom test, for the render characterization tests.
// It only sets the app up and tears it down; every assertion stays in the test files.
// Import it from a file that starts with `// @vitest-environment happy-dom`.

import { IDBFactory } from "fake-indexeddb";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";
import type { Api } from "../../src/api";
import { createWebApi } from "../../src/webdb";
import type { BookInput } from "../../src/types";
import en from "../../src/locales/en.json";

// node paths, not `new URL(...)`: in happy-dom the global URL is the DOM one, which node:fs does not accept
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const API_MODULE = resolve(ROOT, "src/api.ts");
const MAIN_MODULE = resolve(ROOT, "src/main.ts");

/** index.html's <body> without the module script (the test imports main.ts itself). */
const BODY = (() => {
  const html = readFileSync(resolve(ROOT, "index.html"), "utf8");
  const body = html.slice(html.indexOf("<body>") + "<body>".length, html.lastIndexOf("</body>"));
  return body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
})();

type Recorded = { target: EventTarget; type: string; listener: EventListenerOrEventListenerObject; capture: boolean };

let recorded: Recorded[] = [];
let pending = 0;
let running = false;

/** Same answers as the real web API; only counts calls in flight so `settle` knows when the app is idle. */
function counting(real: Api): Api {
  const out = {} as Record<string, unknown>;
  for (const [name, fn] of Object.entries(real)) {
    out[name] = (...args: unknown[]) => {
      pending++;
      let p: Promise<unknown>;
      try {
        p = (fn as (...a: unknown[]) => Promise<unknown>)(...args);
      } catch (err) {
        pending--;
        throw err;
      }
      return p.finally(() => pending--);
    };
  }
  return out as unknown as Api;
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

/**
 * Waits until no API call is in flight, and still none one macrotask later (a finished call's continuation may
 * start the next one). Throws after `limit` rounds so a stuck app fails the test instead of hanging.
 */
export async function settle(limit = 500): Promise<void> {
  for (let i = 0; i < limit; i++) {
    if (pending === 0) {
      await tick();
      if (pending === 0) return;
    } else {
      await tick();
    }
  }
  throw new Error(`app did not settle after ${limit} rounds (${pending} API calls in flight)`);
}

function capture(options?: boolean | AddEventListenerOptions): boolean {
  return typeof options === "boolean" ? options : !!options?.capture;
}

/** Records every document/window listener the app adds, so `teardown` can remove it (the window outlives one app). */
function trackListeners(target: EventTarget) {
  const add = target.addEventListener.bind(target);
  vi.spyOn(target, "addEventListener").mockImplementation((type, listener, options) => {
    if (listener) recorded.push({ target, type, listener, capture: capture(options) });
    add(type, listener, options);
  });
}

// No Date.now stub: the list sorts by updatedAt and then id descending, so books added in order sort deterministically.

/** Deterministic `crypto.getRandomValues` (book uids, so cover colours) and `randomUUID`. */
function stubCrypto() {
  const real = globalThis.crypto;
  let n = 0;
  vi.stubGlobal("crypto", {
    subtle: real.subtle,
    getRandomValues<T extends ArrayBufferView | null>(array: T): T {
      if (array) {
        const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
        // the counter in the first 4 bytes keeps uids unique; the rest varies with it so cover colours differ
        n++;
        for (let i = 0; i < bytes.length; i++) bytes[i] = i < 4 ? (n >>> (8 * (3 - i))) & 0xff : (n * 31 + i * 7) & 0xff;
      }
      return array;
    },
    randomUUID: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  });
}

export interface LaunchOptions {
  /** Runs against the app's own storage before the app starts (books get ids 1, 2, … in order). */
  seed?: (api: Api) => Promise<void>;
  /** localStorage entries set before start, on top of the fixed defaults (English, tutorial off). */
  storage?: Record<string, string>;
}

/** Puts index.html's body in the document and starts a fresh copy of src/main.ts on a fresh IndexedDB. */
export async function launch(opts: LaunchOptions = {}): Promise<void> {
  if (running) throw new Error("launch called twice without teardown");
  running = true;
  recorded = [];
  pending = 0;
  stubCrypto();
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("mybooksort.lang", "en");
  localStorage.setItem("mybooksort.tutorial", "0");
  for (const [k, v] of Object.entries(opts.storage ?? {})) localStorage.setItem(k, v);
  document.documentElement.removeAttribute("data-platform");
  document.documentElement.removeAttribute("data-web");
  document.body.innerHTML = BODY;

  const real = createWebApi(new IDBFactory());
  if (opts.seed) await opts.seed(real);
  const api = counting(real);

  vi.resetModules();
  vi.doMock(API_MODULE, async (importOriginal) => ({ ...(await importOriginal<typeof import("../../src/api")>()), inTauri: false, api: Promise.resolve(api) }));
  trackListeners(document);
  trackListeners(window);
  await import(/* @vite-ignore */ MAIN_MODULE);
  await settle();
}

/** Lets pending writes finish, then removes the app's listeners, mocks and stubs so the next test starts clean. */
export async function teardown(): Promise<void> {
  if (!running) return;
  await settle();
  for (const r of recorded) r.target.removeEventListener(r.type, r.listener, r.capture);
  recorded = [];
  vi.restoreAllMocks();
  vi.doUnmock(API_MODULE);
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.innerHTML = "";
  localStorage.clear();
  sessionStorage.clear();
  running = false;
}

/** Starts and stops the app once, so the first test of a file does not carry the one-time module transform. */
export async function warmUp(): Promise<void> {
  await launch();
  await teardown();
}

/** A BookInput with empty optional fields. */
export function book(title: string, author = "", extra: Partial<BookInput> = {}): BookInput {
  return { title, author, publisher: "", tags: [], description: "", format: "", ...extra };
}

/** The English UI text for `key`, with `{var}` filled like src/i18n.ts does. */
export function text(key: string, vars?: Record<string, string | number>): string {
  const raw = (en as Record<string, string>)[key];
  if (raw === undefined) throw new Error(`no locale key ${key}`);
  return vars ? raw.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : raw;
}

export function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`missing #${id}`);
  return found as T;
}

/** Sets the search box like typing does (one input event). */
export async function typeSearch(value: string): Promise<void> {
  const box = el<HTMLInputElement>("search");
  box.value = value;
  box.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
}

/** Clicks an element and waits for the app to finish what the click started. */
export async function click(target: Element): Promise<void> {
  (target as HTMLElement).click();
  await settle();
}
