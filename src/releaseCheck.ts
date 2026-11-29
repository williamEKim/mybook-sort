// "New version available" check for builds that cannot self-update (Android sideload).
// One GET to the GitHub Releases API; nothing about the user or their records is sent.
const REPO = "williamEKim/mybook-sort";
const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
export const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;

export interface LatestRelease {
  version: string;
  url: string;
}

const KEYS = { notify: "mybooksort.notifyUpdates", last: "mybooksort.updateLastCheck", dismissed: "mybooksort.updateDismissed" } as const;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "v0.3.10" / "0.3.10-beta.1" -> [0, 3, 10]; `null` if it is not a plain x.y.z version. */
export function parseVersion(v: string): number[] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** True if `latest` is a higher version than `current` (numeric, so 0.3.10 > 0.3.9). */
export function isNewer(latest: string, current: string): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** Latest published (non-draft, non-prerelease) release, or `null` if the response is unusable. Throws on network errors. */
export async function fetchLatestRelease(): Promise<LatestRelease | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(API_URL, { headers: { Accept: "application/vnd.github+json" }, signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { tag_name?: unknown; html_url?: unknown };
    if (typeof body.tag_name !== "string" || !parseVersion(body.tag_name)) return null;
    const url = typeof body.html_url === "string" && body.html_url.startsWith(`https://github.com/${REPO}/`) ? body.html_url : RELEASES_URL;
    return { version: body.tag_name.replace(/^v/, ""), url };
  } finally {
    clearTimeout(timer);
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: preference just is not remembered */
  }
}

export const getNotifyUpdates = (): boolean => read(KEYS.notify) !== "0";
export const setNotifyUpdates = (on: boolean) => write(KEYS.notify, on ? "1" : "0");
export const dismissRelease = (version: string) => write(KEYS.dismissed, version);

/** Background check: at most once a day, silent on failure, skips a version the user already dismissed. */
export async function backgroundCheck(current: string, now = Date.now()): Promise<LatestRelease | null> {
  if (!getNotifyUpdates()) return null;
  const last = Number(read(KEYS.last));
  if (last && now - last < DAY_MS) return null;
  const latest = await fetchLatestRelease();
  write(KEYS.last, String(now));
  if (!latest || !isNewer(latest.version, current) || read(KEYS.dismissed) === latest.version) return null;
  return latest;
}
