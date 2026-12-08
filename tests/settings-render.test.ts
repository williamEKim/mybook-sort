// @vitest-environment happy-dom
// Characterization of the settings window render in src/settingsDialog.ts (openSettings, renderSettings, renderWebStatus) for
// the browser build the tests run as (web, mobile, not Tauri). Visibility that CSS decides (data-web, .web-only) is
// not covered: happy-dom does not apply the stylesheet.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import ko from "../src/locales/ko.json";
import { click, el, launch, teardown, text, warmUp } from "./helpers/app";

beforeAll(warmUp);
afterEach(teardown);

const VERSION = (JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../package.json"), "utf8")) as { version: string }).version;
const dlg = () => el<HTMLDialogElement>("settings-dialog");
const options = (id: string) => [...el<HTMLSelectElement>(id).options].map((o) => [o.value, o.textContent]);
const value = (id: string) => el<HTMLSelectElement>(id).value;

describe("settings window", () => {
  it("the browser build marks the page as web and mobile", async () => {
    await launch();
    expect(document.documentElement.dataset.platform).toBe("mobile");
    expect(document.documentElement.hasAttribute("data-web")).toBe(true);
  });

  it("opens with language, mode and size choices filled; one palette means no palette picker", async () => {
    await launch();
    await click(el("btn-settings"));
    expect(dlg().open).toBe(true);
    expect(el("s-message").hidden).toBe(true);
    expect(options("s-language")).toEqual([
      ["auto", text("settings.language.auto")],
      ["en", "English"],
      ["ko", "한국어"],
    ]);
    expect(value("s-language")).toBe("en");
    expect(options("s-mode")).toEqual(["system", "light", "dark"].map((m) => [m, text(`settings.mode.${m}`)]));
    expect(value("s-mode")).toBe("system");
    expect(options("s-size")).toEqual(["small", "medium", "large"].map((s) => [s, text(`settings.textSize.${s}`)]));
    expect(value("s-size")).toBe("small");
    expect(options("s-palette")).toEqual([["plum", text("palette.plum")]]);
    expect(el("s-palette").hidden).toBe(true);
    expect(el("s-palette-label").hidden).toBe(true);
  });

  it("stored choices are shown as selected", async () => {
    await launch({ storage: { "mybooksort.lang": "auto", "mybooksort.mode": "dark", "mybooksort.textSize": "large" } });
    await click(el("btn-settings"));
    expect(value("s-language")).toBe("auto");
    expect(value("s-mode")).toBe("dark");
    expect(value("s-size")).toBe("large");
  });

  it("folder and version in the browser: no path, default badge, folder buttons disabled", async () => {
    await launch();
    await click(el("btn-settings"));
    expect(el("s-path").textContent).toBe("");
    expect(el("s-default-badge").hidden).toBe(false);
    expect(el<HTMLButtonElement>("s-reset").disabled).toBe(true);
    expect(el<HTMLButtonElement>("s-reveal").disabled).toBe(true);
    expect(el<HTMLButtonElement>("s-change").disabled).toBe(true);
    expect(el("s-version").textContent).toBe(text("settings.version", { version: VERSION }));
    expect(el<HTMLInputElement>("s-librarian").checked).toBe(false);
  });

  it("backup status: never backed up, and no storage-protection line without the browser API", async () => {
    await launch();
    await click(el("btn-settings"));
    expect(el("s-backup-status").textContent).toBe(text("settings.backup.never"));
    expect(el("s-persist").textContent).toBe("");
  });

  it("backup status names the date of the last backup", async () => {
    const when = Date.UTC(2026, 2, 14, 12);
    await launch({ storage: { "mybooksort.lastBackup": String(when) } });
    await click(el("btn-settings"));
    expect(el("s-backup-status").textContent).toBe(text("settings.backup.last", { date: new Date(when).toLocaleDateString("en") }));
  });

  it("the export sections start folded and open one at a time", async () => {
    await launch();
    await click(el("btn-settings"));
    expect(el("s-xbackup-opts").hidden).toBe(true);
    expect(el("s-xcsv-opts").hidden).toBe(true);
    await click(el("s-xcsv"));
    expect(el("s-xcsv-opts").hidden).toBe(false);
    expect(el("s-xcsv").getAttribute("aria-expanded")).toBe("true");
    await click(el("s-xbackup"));
    expect(el("s-xbackup-opts").hidden).toBe(false);
    expect(el("s-xcsv-opts").hidden).toBe(true);
    expect(el("s-xcsv").getAttribute("aria-expanded")).toBe("false");
  });

  it("choosing Korean redraws the page text and the open settings in Korean", async () => {
    await launch();
    await click(el("btn-settings"));
    const lang = el<HTMLSelectElement>("s-language");
    lang.value = "ko";
    lang.dispatchEvent(new Event("change", { bubbles: true }));
    expect(localStorage.getItem("mybooksort.lang")).toBe("ko");
    expect(document.documentElement.lang).toBe("ko");
    expect(el("page-title").textContent).toBe(ko["tab.library"]);
    expect(el("s-close").textContent).toBe(ko["action.close"]);
    expect(options("s-mode")[0]).toEqual(["system", ko["settings.mode.system"]]);
    expect(value("s-language")).toBe("ko");
  });

  it("Close closes it", async () => {
    await launch();
    await click(el("btn-settings"));
    await click(el("s-close"));
    expect(dlg().open).toBe(false);
  });
});
