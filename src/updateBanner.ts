// The update banners: desktop updater, Android release page, browser/PWA reload, and the manual check in settings
// (moved out of main.ts unchanged).

import { inTauri } from "./api";
import { $ } from "./dom";
import { t } from "./i18n";
import { dismissRelease, fetchLatestRelease, isNewer, RELEASES_URL, type LatestRelease } from "./releaseCheck";
import { errorText } from "./toast";
import type { Settings } from "./types";
import { checkForUpdate, type PendingUpdate } from "./updater";

let pendingUpdate: PendingUpdate | null = null;

export function showUpdateBanner(update: PendingUpdate) {
  pendingUpdate = update;
  $("banner-update-text").textContent = t("update.available", { version: update.version });
  $("banner-update").hidden = false;
}

// Android sideload builds cannot install updates themselves: the banner just points at the release page.
let pendingRelease: LatestRelease | null = null;

export function showReleaseBanner(rel: LatestRelease) {
  pendingRelease = rel;
  $("banner-update-text").textContent = t("update.available", { version: rel.version });
  $("banner-update-install").hidden = true;
  $("banner-update-open").hidden = false;
  $("banner-update").hidden = false;
}

export async function openReleasePage() {
  const url = pendingRelease?.url ?? RELEASES_URL;
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}

// Browser/PWA build: a newer build is installed in the background and waits for the user to reload.
export function showReloadBanner(apply: () => void) {
  $("banner-update-text").textContent = t("update.ready");
  $("banner-update-install").hidden = true;
  $("banner-update-open").hidden = true;
  const btn = $("banner-update-reload");
  btn.hidden = false;
  btn.onclick = () => {
    btn.setAttribute("disabled", "");
    apply();
  };
  $("banner-update").hidden = false;
}

export function dismissUpdateBanner() {
  if (pendingRelease) dismissRelease(pendingRelease.version);
  $("banner-update").hidden = true;
}

export async function installUpdate() {
  if (!pendingUpdate) return;
  const btn = $<HTMLButtonElement>("banner-update-install");
  btn.disabled = true;
  try {
    await pendingUpdate.install((pct) => {
      $("banner-update-text").textContent = t("update.downloading", { percent: pct ?? "…" });
    });
  } catch (err) {
    btn.disabled = false;
    $("banner-update-text").textContent = t("settings.updateFailed", { error: errorText(err) });
  }
}

export async function manualUpdateCheck(
  state: { settings: Settings | null },
  setSettingsMessage: (text: string, isError?: boolean) => void,
  setSettingsError: (text: string) => void,
) {
  const btn = $<HTMLButtonElement>("s-update");
  if (state.settings?.mobile) {
    btn.disabled = true;
    setSettingsMessage(t("settings.checking"));
    try {
      const rel = await fetchLatestRelease();
      if (rel && isNewer(rel.version, state.settings.version)) {
        showReleaseBanner(rel);
        setSettingsMessage(t("update.available", { version: rel.version }));
      } else {
        setSettingsMessage(t("settings.upToDate"));
      }
    } catch (err) {
      setSettingsError(t("settings.updateFailed", { error: errorText(err) }));
    } finally {
      btn.disabled = false;
    }
    return;
  }
  if (!inTauri) {
    setSettingsMessage(t("settings.updateUnavailable"));
    return;
  }
  btn.disabled = true;
  setSettingsMessage(t("settings.checking"));
  try {
    const u = await checkForUpdate();
    if (u) {
      showUpdateBanner(u);
      setSettingsMessage(t("update.available", { version: u.version }));
    } else {
      setSettingsMessage(t("settings.upToDate"));
    }
  } catch (err) {
    setSettingsError(t("settings.updateFailed", { error: errorText(err) }));
  } finally {
    btn.disabled = false;
  }
}
