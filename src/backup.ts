// Backup reminders for the browser/PWA build. Browsers can clear a site's data (low disk space,
// the user clearing history, an iOS web app being removed), so the CSV export is the real backup;
// this module only decides when to remind the user. Nothing here leaves the device.

import type { Book } from "./types";

const KEYS = { last: "mybooksort.lastBackup", snooze: "mybooksort.backupSnoozeUntil" } as const;
const DAY_MS = 24 * 60 * 60 * 1000;
export const NUDGE_AFTER_DAYS = 7;
export const SNOOZE_DAYS = 3;

function read(key: string): number | null {
  try {
    const v = Number(localStorage.getItem(key));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
function write(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* storage unavailable: the reminder just may repeat */
  }
}

export const getLastBackup = (): number | null => read(KEYS.last);
export const getSnoozeUntil = (): number | null => read(KEYS.snooze);
export const markBackedUp = (now = Date.now()): void => write(KEYS.last, now);
export const snoozeBackupNudge = (now = Date.now()): void => write(KEYS.snooze, now + SNOOZE_DAYS * DAY_MS);

export interface BackupStatus {
  /** Whole days since the last backup (or since the oldest record if there never was one). */
  days: number;
  /** Time to remind the user. */
  nudge: boolean;
}

/**
 * Remind when there are records, something changed since the last backup, at least a week has
 * passed (since the last backup, or since the oldest record if never backed up), and the user has
 * not just dismissed the reminder.
 */
export function backupStatus(
  books: readonly Pick<Book, "createdAt" | "updatedAt" | "deletedAt">[],
  lastBackup: number | null,
  snoozeUntil: number | null,
  now: number,
): BackupStatus {
  if (books.length === 0) return { days: 0, nudge: false };
  const latestChange = Math.max(...books.map((b) => Math.max(b.createdAt, b.updatedAt, b.deletedAt ?? 0)));
  const baseline = lastBackup ?? Math.min(...books.map((b) => b.createdAt));
  const days = Math.max(0, Math.floor((now - baseline) / DAY_MS));
  const unbacked = lastBackup === null || latestChange > lastBackup;
  const snoozed = snoozeUntil !== null && now < snoozeUntil;
  return { days, nudge: unbacked && days >= NUDGE_AFTER_DAYS && !snoozed };
}
