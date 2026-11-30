// Service worker registration for the browser/PWA build (see scripts/pwa-plugin.ts).

const HOUR_MS = 60 * 60 * 1000;

/**
 * Registers /sw.js. When a newer build has been installed in the background, `onUpdateReady` is
 * called with a function that switches to it; the page then reloads itself.
 */
export async function registerServiceWorker(onUpdateReady: (apply: () => void) => void): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker;
  const hadController = Boolean(sw.controller);
  const reg = await sw.register("/sw.js");

  const offer = (worker: ServiceWorker) => onUpdateReady(() => worker.postMessage("SKIP_WAITING"));
  if (reg.waiting && hadController) offer(reg.waiting);
  reg.addEventListener("updatefound", () => {
    const worker = reg.installing;
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed" && sw.controller) offer(worker);
    });
  });

  // The very first install also fires controllerchange (the worker claims the page); only an update should reload.
  let reloading = false;
  sw.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  // An installed app can stay open for days: look for a new build when it comes back to the foreground.
  let lastCheck = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Date.now() - lastCheck < HOUR_MS) return;
    lastCheck = Date.now();
    void reg.update().catch(() => undefined);
  });
}

export interface InstallEnv {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  /** `navigator.standalone` (iOS) */
  standalone: boolean;
  /** `(display-mode: standalone)` */
  displayModeStandalone: boolean;
}

export function currentInstallEnv(): InstallEnv {
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: (navigator as unknown as { standalone?: boolean }).standalone === true,
    displayModeStandalone: typeof matchMedia === "function" && matchMedia("(display-mode: standalone)").matches,
  };
}

/**
 * True on an iPhone/iPad when the page is open in a Safari tab instead of from the Home Screen.
 * Data saved in a tab is not shared with the Home Screen app, so those users should install first.
 */
export function needsInstallHint(env: InstallEnv): boolean {
  const ios = /iPhone|iPad|iPod/.test(env.userAgent) || (env.platform === "MacIntel" && env.maxTouchPoints > 1);
  return ios && !env.standalone && !env.displayModeStandalone;
}

/** Asks the browser not to clear this site's data. `null` if the browser has no such API. */
export async function requestPersistentStorage(): Promise<boolean | null> {
  const storage = navigator.storage;
  if (!storage?.persist || !storage.persisted) return null;
  try {
    return (await storage.persisted()) || (await storage.persist());
  } catch {
    return null;
  }
}
