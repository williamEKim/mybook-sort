// Update checks via the Tauri updater plugin (GitHub Releases `latest.json`).
import { inTauri } from "./api";

export interface PendingUpdate {
  version: string;
  install(onProgress: (percent: number | null) => void): Promise<void>;
}

/** Returns the available update, or `null` if up to date. Throws if the check itself fails. */
export async function checkForUpdate(): Promise<PendingUpdate | null> {
  if (!inTauri) throw new Error("not-in-app");
  const { check } = await import("@tauri-apps/plugin-updater");
  const update = await check();
  if (!update) return null;
  return {
    version: update.version,
    async install(onProgress) {
      let total = 0;
      let done = 0;
      await update.downloadAndInstall((e) => {
        if (e.event === "Started") total = e.data.contentLength ?? 0;
        else if (e.event === "Progress") {
          done += e.data.chunkLength;
          onProgress(total ? Math.min(100, Math.round((done / total) * 100)) : null);
        }
      });
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    },
  };
}
