// Import, restore and export flows: CSV import, sample import, full backup merge/replace, and the mobile/browser export
// with the Android file bridge (moved out of main.ts unchanged).
// Handles only the DOM and the flow; the backup calculations stay in backup.ts, which this module calls.

import type { Api } from "./api";
import { markBackedUp } from "./backup";
import { copyText } from "./copyMenu";
import { $ } from "./dom";
import { t } from "./i18n";
import { isLocTag, type LocResult } from "./locTag";
import SAMPLE_CSV from "./sample/sample-books.csv?raw";
import { renderWebStatus, setSettingsMessage, updateBackupBanner } from "./settingsDialog";
import { confirmDialog, errorText, toast } from "./toast";
import type { BackupMode, BackupPreview, Book, ImportMode, ImportPreview, Settings } from "./types";

/** The part of main.ts's `state` the import and export flows read (main passes its own state object). */
export interface TransferState {
  books: Book[];
  trashed: Book[];
  settings: Settings | null;
}

/** Books carrying a `#loc:` place tag (see locTag.ts); set while an import is running to report what happened to them. */
export let locReport: LocResult | null = null;

/** Asks what to do with rows that match existing records. Resolves to `null` if cancelled. */
function chooseImportMode(preview: ImportPreview): Promise<ImportMode | null> {
  const dlg = $<HTMLDialogElement>("import-dialog");
  $("import-counts").textContent = t("import.counts", { existing: preview.existing, new: preview.new });
  const ignored = $("import-ignored");
  ignored.hidden = preview.ignored === 0;
  ignored.textContent = preview.ignored ? t("import.ignored", { ignored: preview.ignored }) : "";
  dlg.returnValue = "";
  return new Promise((resolve) => {
    dlg.addEventListener(
      "close",
      () => resolve(dlg.returnValue === "skip" || dlg.returnValue === "merge" || dlg.returnValue === "overwrite" ? dlg.returnValue : null),
      { once: true },
    );
    dlg.showModal();
  });
}

/** Previews a CSV, asks what to do with duplicates (only if there are any), then imports it. */
export async function importCsvFlow(state: TransferState, api: Api, reload: () => Promise<void>, text: string): Promise<void> {
  const preview = await api.previewImportCsv(text);
  let mode: ImportMode = "skip";
  if (preview.existing > 0) {
    const chosen = await chooseImportMode(preview);
    if (!chosen) return;
    mode = chosen;
  }
  const sum = await api.importCsvText(text, mode);
  const loc: LocResult = { placed: 0, cleared: 0, left: 0 };
  locReport = loc;
  try {
    await reload(); // also applies the `#loc:` place tags of the imported books
  } finally {
    locReport = null;
  }
  loc.left = state.books.filter((b) => b.tags.some(isLocTag)).length;
  const base =
    mode === "skip"
      ? t("settings.imported", { added: sum.added, skipped: sum.skipped })
      : t("settings.importedUpdate", { added: sum.added, updated: sum.updated, unchanged: sum.unchanged, skipped: sum.skipped });
  setSettingsMessage(loc.placed + loc.left > 0 ? `${base} ${t("settings.importedLoc", { placed: loc.placed, left: loc.left })}` : base);
}

/** Adds the sample books through the ordinary CSV import, so they are stored exactly like an imported file. */
export async function importSample(api: Api, reload: () => Promise<void>): Promise<void> {
  const btn = $<HTMLButtonElement>("empty-sample");
  btn.disabled = true;
  try {
    const sum = await api.importCsvText(SAMPLE_CSV, "skip");
    await reload();
    toast(t("toast.sampleAdded", { n: sum.added }));
  } catch (err) {
    toast(t("toast.error", { error: errorText(err) }));
  } finally {
    btn.disabled = false;
  }
}

/** Asks how to apply a full backup. Replace needs a second, explicit confirmation. */
async function chooseBackupMode(preview: BackupPreview): Promise<BackupMode | null> {
  const dlg = $<HTMLDialogElement>("backup-dialog");
  $("backup-counts").textContent = t("backupImport.counts", {
    books: preview.books,
    newBooks: preview.newBooks,
    copies: preview.copies,
    templates: preview.templates,
    floors: preview.floors,
  });
  dlg.returnValue = "";
  const picked = await new Promise<string>((resolve) => {
    dlg.addEventListener("close", () => resolve(dlg.returnValue), { once: true });
    dlg.showModal();
  });
  if (picked === "merge") return "merge";
  if (picked === "replace") return (await confirmDialog(t("backupImport.replaceConfirm"), t("backupImport.replaceOk"))) ? "replace" : null;
  return null;
}

/** Previews a full backup, asks merge or replace, applies it and reloads the list. */
export async function importBackupFlow(api: Api, reload: () => Promise<void>, text: string): Promise<void> {
  const preview = await api.previewBackup(text);
  const mode = await chooseBackupMode(preview);
  if (!mode) return;
  const sum = await api.importBackupText(text, mode);
  await reload();
  const { replaced, clearedLocations: _c, ...counts } = sum;
  const base = replaced ? t("settings.backup.replaced", counts) : t("settings.backup.merged", counts);
  setSettingsMessage(sum.clearedLocations ? `${base} ${t("settings.backup.cleared", { cleared: sum.clearedLocations })}` : base);
}

/** Mobile export: hand the CSV to the system share sheet, or copy it if sharing files is unavailable. */
/** Returns true if the file was handed over (shared, downloaded or copied); false if the user cancelled. */
/** Browser build: hands the CSV to the browser as a download (Android: Downloads folder). */
export interface AndroidFiles {
  shareCsv(name: string, text: string, note: string): boolean;
  saveCsv(name: string, text: string): boolean;
}
/** The Kotlin file bridge, present only in the Android app. */
export function androidFiles(): AndroidFiles | null {
  const b = (window as unknown as { MybooksortFiles?: Partial<AndroidFiles> }).MybooksortFiles;
  return b && typeof b.shareCsv === "function" && typeof b.saveCsv === "function" ? (b as AndroidFiles) : null;
}

function downloadCsvFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Mobile/browser export. "share" opens the system share sheet (falling back to a download in a
 * browser, or the clipboard in the app); "save" always downloads a file (browser build only), which
 * is the dependable way to keep a copy on the device when the share sheet has no "save" target.
 */
export async function exportCsvMobile(
  state: TransferState, api: Api, how: "share" | "save" = "share",
  opts: { ids?: number[]; say?: (message: string) => void; json?: boolean } = {},
): Promise<boolean> {
  const say = opts.say ?? setSettingsMessage;
  const partial = !!opts.ids; // a selection, not a full backup: does not silence the backup reminder
  const json = !!opts.json; // the full backup (JSON) instead of the CSV
  const text = json ? await api.exportBackupText() : await api.exportCsvText(opts.ids);
  const file = new File([text], json ? "mybooksort-backup.json" : partial ? "mybooksort-selection.csv" : "mybooksort-export.csv", {
    type: json ? "application/json" : "text/csv",
  });
  const kind = json ? "JSON" : "CSV";

  // Android app: the WebView has no Web Share API, so the Kotlin FileBridge opens the system share sheet
  // (or saves to Downloads). If it is missing or fails, fall through to the clipboard below.
  const files = androidFiles();
  if (files && !state.settings?.web) {
    if (how === "save") {
      if (files.saveCsv(file.name, text)) {
        say(t("settings.savedDownloads"));
        return true;
      }
    } else if (files.shareCsv(file.name, text, `mybooksort ${kind} ${partial ? "export" : "backup"} (${new Date().toISOString().slice(0, 10)})`)) {
      say(t("settings.shared"));
      return true;
    }
  }
  if (how === "share" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      // iOS: files only, because a title or text makes it save an extra text file next to the CSV.
      // Android: also pass a subject and a short note, so mail and chat apps that ignore the file
      // still send something recognizable (the file is attached by apps that accept it).
      const android = !!state.settings?.web && /android/i.test(navigator.userAgent);
      await navigator.share(
        android
          ? { files: [file], title: "mybooksort", text: `mybooksort ${kind} ${partial ? "export" : "backup"} (${new Date().toISOString().slice(0, 10)})` }
          : { files: [file] },
      );
      say(t("settings.shared"));
      if (!partial) noteBackup(state);
      return true;
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return false; // user closed the share sheet
    }
  }
  if (state.settings?.web) {
    downloadCsvFile(file);
    say(json ? t("settings.backup.downloaded") : t("settings.downloaded"));
    if (!partial) noteBackup(state);
    return true;
  }
  // copyText also works where navigator.clipboard is missing (plain http on a LAN address)
  if (!(await copyText(text, document.querySelector<HTMLElement>("dialog[open]") ?? document.body))) throw new Error(t("copy.failed"));
  say(json ? t("settings.backup.copied") : t("settings.copied"));
  return true;
}

/** Browser build: remember that the records were exported, which silences the backup reminder. */
export function noteBackup(state: TransferState) {
  if (!state.settings?.web) return;
  markBackedUp();
  updateBackupBanner(state);
  renderWebStatus(state);
}
