import { describe, expect, it } from "vitest";
import { backupStatus } from "../src/backup";
import { needsInstallHint, type InstallEnv } from "../src/pwa";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;
const rec = (created: number, updated = created, deleted: number | null = null) => ({ createdAt: created, updatedAt: updated, deletedAt: deleted });

describe("backup reminder", () => {
  it("stays quiet with no records", () => {
    expect(backupStatus([], null, null, NOW).nudge).toBe(false);
  });
  it("stays quiet for a new library", () => {
    expect(backupStatus([rec(NOW - 2 * DAY)], null, null, NOW)).toEqual({ days: 2, nudge: false });
  });
  it("reminds after a week without any backup, counting from the oldest record", () => {
    expect(backupStatus([rec(NOW - 9 * DAY), rec(NOW - DAY)], null, null, NOW)).toEqual({ days: 9, nudge: true });
  });
  it("counts from the last backup once there is one, and only if something changed since", () => {
    const last = NOW - 10 * DAY;
    expect(backupStatus([rec(NOW - 30 * DAY, NOW - 20 * DAY)], last, null, NOW).nudge).toBe(false); // nothing new since the backup
    expect(backupStatus([rec(NOW - 30 * DAY, NOW - 5 * DAY)], last, null, NOW)).toEqual({ days: 10, nudge: true });
    expect(backupStatus([rec(NOW - 30 * DAY, NOW - 30 * DAY, NOW - 2 * DAY)], last, null, NOW).nudge).toBe(true); // trashing counts as a change
  });
  it("does not remind again right after a recent backup", () => {
    expect(backupStatus([rec(NOW - 30 * DAY, NOW - DAY)], NOW - 2 * DAY, null, NOW).nudge).toBe(false);
  });
  it("respects a snooze", () => {
    const old = [rec(NOW - 20 * DAY)];
    expect(backupStatus(old, null, NOW + DAY, NOW).nudge).toBe(false);
    expect(backupStatus(old, null, NOW - 1, NOW).nudge).toBe(true);
  });
});

describe("install hint", () => {
  const base: InstallEnv = { userAgent: "", platform: "", maxTouchPoints: 0, standalone: false, displayModeStandalone: false };
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
  it("shows on an iPhone in a Safari tab", () => {
    expect(needsInstallHint({ ...base, userAgent: iphone })).toBe(true);
  });
  it("shows on an iPad that reports itself as a Mac", () => {
    expect(needsInstallHint({ ...base, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 5 })).toBe(true);
  });
  it("hides once opened from the Home Screen", () => {
    expect(needsInstallHint({ ...base, userAgent: iphone, standalone: true })).toBe(false);
    expect(needsInstallHint({ ...base, userAgent: iphone, displayModeStandalone: true })).toBe(false);
  });
  it("never shows on a desktop Mac or Android", () => {
    expect(needsInstallHint({ ...base, userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 })).toBe(false);
    expect(needsInstallHint({ ...base, userAgent: "Mozilla/5.0 (Linux; Android 15)" })).toBe(false);
  });
});
