// The settings screen and the banners it uses: settings messages, the settings render, folder relocation, the folder
// warning banner, and the browser build's backup reminder, install hint and storage protection (moved out of main.ts unchanged).

import { inTauri, type Api } from "./api";
import { MODES, TEXT_SIZES, getModePreference, getPalette, getTextSize } from "./appearance";
import { backupStatus, getLastBackup, getSnoozeUntil } from "./backup";
import { $, h } from "./dom";
import { currentLanguage, getLanguagePreference, languages, t } from "./i18n";
import { alertIcon, checkIcon } from "./icons";
import { PALETTES } from "./palettes";
import { currentInstallEnv, needsInstallHint, requestPersistentStorage } from "./pwa";
import { errorText } from "./toast";
import type { Book, Settings } from "./types";

/** The part of main.ts's `state` the settings screen and its banners read and write (main passes its own state object). */
export interface SettingsState {
  books: Book[];
  trashed: Book[];
  settings: Settings | null;
}

// ---- browser/PWA build: backup reminder, install hint, storage protection -------------------------

let storagePersisted: boolean | null = null;

export function updateBackupBanner(state: SettingsState) {
  if (!state.settings?.web) return;
  const s = backupStatus([...state.books, ...state.trashed], getLastBackup(), getSnoozeUntil(), Date.now());
  $("banner-backup").hidden = !s.nudge;
  if (s.nudge) $("banner-backup-text").textContent = t("backup.nudge", { days: s.days });
}

export function renderWebStatus(state: SettingsState) {
  if (!state.settings?.web) return;
  const last = getLastBackup();
  $("s-backup-status").textContent = last
    ? t("settings.backup.last", { date: new Date(last).toLocaleDateString(currentLanguage()) })
    : t("settings.backup.never");
  $("s-persist").textContent = storagePersisted === null ? "" : t(storagePersisted ? "settings.persist.on" : "settings.persist.off");
}

export function startWebGuards(state: SettingsState) {
  if (needsInstallHint(currentInstallEnv())) {
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem("mybooksort.installHintHidden") === "1";
    } catch {
      /* show it */
    }
    $("banner-install").hidden = dismissed;
  }
  void requestPersistentStorage().then((v) => {
    storagePersisted = v;
    renderWebStatus(state);
  });
}

let settingsMsgTimer = 0;

/** The message banner at the top of the settings window. Successes fade after a few seconds, errors stay. */
export function setSettingsMessage(text: string, isError = false) {
  const box = $("s-message");
  window.clearTimeout(settingsMsgTimer);
  box.classList.toggle("error", isError);
  if (!text) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  box.replaceChildren(h("span", { class: "msg-ico", "aria-hidden": "true" }, isError ? alertIcon() : checkIcon()), h("span", { class: "msg-text" }, text));
  box.hidden = false;
  if (!isError) settingsMsgTimer = window.setTimeout(() => setSettingsMessage(""), 6000);
}

export function setSettingsError(text: string) {
  setSettingsMessage(text, true);
}

function fillSelect(id: string, options: readonly (readonly [string, string])[], value: string) {
  const sel = $<HTMLSelectElement>(id);
  sel.textContent = "";
  for (const [v, label] of options) sel.append(h("option", { value: v }, label));
  sel.value = value;
}

export function renderSettings(state: SettingsState) {
  const s = state.settings;
  const langSelect = $<HTMLSelectElement>("s-language");
  langSelect.textContent = "";
  langSelect.append(h("option", { value: "auto" }, t("settings.language.auto")));
  for (const l of languages) langSelect.append(h("option", { value: l.code }, l.name));
  langSelect.value = getLanguagePreference();

  fillSelect("s-mode", MODES.map((m) => [m, t(`settings.mode.${m}`)]), getModePreference());
  fillSelect("s-palette", PALETTES.map((p) => [p.id, t(p.nameKey)]), getPalette());
  // With a single palette installed there is nothing to choose, so the picker stays hidden.
  $("s-palette").hidden = $("s-palette-label").hidden = PALETTES.length < 2;
  fillSelect("s-size", TEXT_SIZES.map((v) => [v, t(`settings.textSize.${v}`)]), getTextSize());

  renderWebStatus(state);
  if (s) {
    $("s-path").textContent = s.dataDir;
    $("s-default-badge").hidden = !s.isDefault;
    $<HTMLButtonElement>("s-reset").disabled = s.isDefault;
    $<HTMLButtonElement>("s-reveal").disabled = !inTauri;
    $<HTMLButtonElement>("s-change").disabled = !inTauri;
    $("s-version").textContent = t("settings.version", { version: s.version });
  }
}

export async function applyRelocation(state: SettingsState, reload: () => Promise<void>, r: { settings: Settings; reusedExisting: boolean }) {
  state.settings = r.settings;
  await reload();
  renderSettings(state);
  updateWarningBanner(state);
  setSettingsMessage(t(r.reusedExisting ? "settings.folder.reused" : "settings.folder.copied"));
}

export async function openSettings(state: SettingsState, api: Api) {
  state.settings = await api.getSettings();
  setSettingsMessage("");
  renderSettings(state);
  $<HTMLDialogElement>("settings-dialog").showModal();
}

export async function revealLibraryFolder(state: SettingsState) {
  const s = state.settings;
  if (!s) return;
  try {
    const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
    const sep = s.dataDir.includes("\\") ? "\\" : "/";
    await revealItemInDir(`${s.dataDir.replace(/[\\/]$/, "")}${sep}mybooksort.db`);
  } catch (err) {
    setSettingsError(errorText(err));
  }
}

export function updateWarningBanner(state: SettingsState) {
  const w = state.settings?.warning ?? null;
  $("banner-warning").hidden = !w;
  $("banner-warning-text").textContent = w ? t("warning.folderUnavailable", { dir: w.dir, error: w.error }) : "";
}
