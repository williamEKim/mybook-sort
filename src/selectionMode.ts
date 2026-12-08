// Selection mode: the selection bar, select all, and the bulk delete, restore and export (moved out of main.ts unchanged).

import type { Api } from "./api";
import { $ } from "./dom";
import { t } from "./i18n";
import type { Hit } from "./search";
import { confirmDialog, fail, toast } from "./toast";
import type { Settings } from "./types";

/** The part of main.ts's `state` selection mode reads and writes (main passes its own state object). */
export interface SelectionState {
  view: string;
  selecting: boolean;
  selected: Set<number>;
  settings: Settings | null;
}

/** main.ts's mobile/browser export, passed in by main. */
export type ExportCsvMobile = (how?: "share" | "save", opts?: { ids?: number[]; say?: (message: string) => void; json?: boolean }) => Promise<boolean>;

export function updateSelectionBar(state: SelectionState, hits: Hit[]) {
  const bar = $("selbar");
  bar.hidden = !state.selecting;
  if (!state.selecting) return;
  const inTrash = state.view === "trash";
  const n = state.selected.size;
  const all = hits.length > 0 && hits.every((x) => state.selected.has(x.book.id));
  $("sel-count").textContent = n ? t("select.count", { n }) : t("select.countNone");
  const box = $<HTMLInputElement>("sel-all");
  box.checked = all;
  box.indeterminate = n > 0 && !all;
  box.disabled = hits.length === 0;
  $("sel-export").hidden = inTrash;
  $("sel-restore").hidden = !inTrash;
  $("sel-delete").textContent = inTrash ? t("select.purge") : t("select.delete");
  for (const id of ["sel-export", "sel-restore", "sel-delete"]) $<HTMLButtonElement>(id).disabled = n === 0;
}

export function enterSelection(state: SelectionState, render: () => void) {
  state.selecting = true;
  state.selected.clear();
  render();
}

export function exitSelection(state: SelectionState, render: () => void) {
  state.selecting = false;
  state.selected.clear();
  render();
}

export function toggleSelected(state: SelectionState, computeHits: () => Hit[], id: number, card: HTMLElement | null) {
  const on = !state.selected.has(id);
  if (on) state.selected.add(id);
  else state.selected.delete(id);
  if (card) {
    card.classList.toggle("selected", on);
    const box = card.querySelector<HTMLInputElement>(".sel-box");
    if (box) box.checked = on;
  }
  updateSelectionBar(state, computeHits());
}

/** "Select all" always means everything the current search and filter shows, not only the first page. */
export function toggleSelectAll(state: SelectionState, computeHits: () => Hit[], render: () => void) {
  const hits = computeHits();
  const all = hits.length > 0 && hits.every((x) => state.selected.has(x.book.id));
  state.selected.clear();
  if (!all) for (const x of hits) state.selected.add(x.book.id);
  render();
}

async function eachSelected(state: SelectionState, fn: (id: number) => Promise<void>): Promise<number> {
  let done = 0;
  for (const id of [...state.selected]) {
    await fn(id);
    done++;
  }
  return done;
}

export async function selectionDelete(state: SelectionState, api: Api, render: () => void, reload: () => Promise<void>) {
  const ids = [...state.selected];
  const n = ids.length;
  if (!n) return;
  try {
    if (state.view === "trash") {
      if (!(await confirmDialog(t("confirm.purgeN", { n }), t("select.purge")))) return;
      await eachSelected(state, (id) => api.purgeBook(id));
      exitSelection(state, render);
      await reload();
      toast(t("toast.purgedN", { n }));
    } else {
      if (!(await confirmDialog(t("confirm.trashN", { n }), t("select.delete")))) return;
      await eachSelected(state, (id) => api.trashBook(id));
      exitSelection(state, render);
      await reload();
      toast(t("toast.trashedN", { n }), {
        label: t("action.undo"),
        run: () => void Promise.all(ids.map((id) => api.restoreBook(id))).then(reload).catch(fail),
      });
    }
  } catch (err) {
    await reload().catch(() => undefined); // some records may already have been changed
    fail(err);
  }
}

export async function selectionRestore(state: SelectionState, api: Api, render: () => void, reload: () => Promise<void>) {
  const n = state.selected.size;
  if (!n) return;
  try {
    await eachSelected(state, (id) => api.restoreBook(id));
    exitSelection(state, render);
    await reload();
    toast(t("toast.restoredN", { n }));
  } catch (err) {
    await reload().catch(() => undefined);
    fail(err);
  }
}

export async function selectionExport(state: SelectionState, api: Api, render: () => void, exportCsvMobile: ExportCsvMobile) {
  const ids = [...state.selected];
  const n = ids.length;
  if (!n) return;
  try {
    if (state.settings?.mobile || state.settings?.web) {
      const done = await exportCsvMobile("share", { ids, say: (m) => toast(m) });
      if (done) exitSelection(state, render);
      return;
    }
    const path = await api.exportCsv(t("settings.export.pick"), ids);
    if (path) {
      toast(t("toast.exportedTo", { n, path }));
      exitSelection(state, render);
    }
  } catch (err) {
    fail(err);
  }
}
