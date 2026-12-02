// "Move all": sends every book of one cell to another cell in one step.
import { preferredFloor, rememberFloor } from "./lastFloor";
import { cellOptions, listBookcases } from "./places";
import type { Layout } from "./types";

export interface MoveAllDeps {
  t: (key: string, vars?: Record<string, string | number>) => string;
  layout: () => Layout;
  /** Called with the chosen target; resolves when the books have moved. */
  run: (from: { bookcaseUid: string; cellUid: string }, to: { bookcaseUid: string; cellUid: string }) => Promise<void>;
}

export interface MoveAllRequest {
  from: { bookcaseUid: string; cellUid: string };
  /** Name of the source place and how many books will move, for the heading. */
  fromText: string;
  count: number;
}

export function setupMoveAll(deps: MoveAllDeps): (req: MoveAllRequest) => void {
  const { t } = deps;
  const dlg = document.createElement("dialog");
  dlg.id = "moveall-dialog";
  dlg.innerHTML = `
    <div class="dialog-body">
      <h2 id="ma-title"></h2>
      <p id="ma-hint" class="hint"></p>
      <div class="place-row"><select id="ma-floor"></select><select id="ma-case"></select><select id="ma-cell"></select></div>
    </div>
    <div class="dialog-actions">
      <button type="button" id="ma-go" class="primary"></button>
      <button type="button" id="ma-cancel"></button>
    </div>`;
  document.body.append(dlg);
  const q = <E extends HTMLElement>(sel: string) => dlg.querySelector(sel) as E;
  const floorSel = q<HTMLSelectElement>("#ma-floor");
  const caseSel = q<HTMLSelectElement>("#ma-case");
  const cellSel = q<HTMLSelectElement>("#ma-cell");
  const go = q<HTMLButtonElement>("#ma-go");
  let req: MoveAllRequest | null = null;

  const fill = (sel: HTMLSelectElement, items: { value: string; text: string }[], value = "") => {
    sel.replaceChildren(...[{ value: "", text: t("place.none") }, ...items].map((i) => Object.assign(document.createElement("option"), { value: i.value, textContent: i.text })));
    sel.value = items.some((i) => i.value === value) ? value : "";
  };
  function pickFloor() {
    fill(caseSel, listBookcases(deps.layout()).filter((b) => b.floorId === floorSel.value).map((b) => ({ value: b.uid, text: b.label })));
    pickCase();
  }
  function pickCase() {
    const bc = listBookcases(deps.layout()).find((b) => b.uid === caseSel.value);
    fill(cellSel, bc ? cellOptions(bc.template).map((c) => ({ value: c.id, text: t("place.cell", { tier: c.tier, cell: c.cell }) })) : []);
    cellSel.disabled = !bc;
    sync();
  }
  function sync() {
    // Moving a cell onto itself does nothing, so it stays disabled.
    go.disabled = !req || !cellSel.value || (caseSel.value === req.from.bookcaseUid && cellSel.value === req.from.cellUid);
  }
  floorSel.addEventListener("change", () => {
    rememberFloor(floorSel.value);
    pickFloor();
  });
  caseSel.addEventListener("change", pickCase);
  cellSel.addEventListener("change", sync);
  q("#ma-cancel").addEventListener("click", () => dlg.close());
  go.addEventListener("click", () => {
    if (!req) return;
    go.disabled = true;
    void deps
      .run(req.from, { bookcaseUid: caseSel.value, cellUid: cellSel.value })
      .then(() => dlg.close())
      .catch(() => sync()); // the caller reports the error
  });

  return (request) => {
    req = request;
    q("#ma-title").textContent = t("moveAll.title", { place: request.fromText });
    q("#ma-hint").textContent = t("moveAll.hint", { n: request.count });
    go.textContent = t("moveAll.go");
    q("#ma-cancel").textContent = t("action.cancel");
    const floors = [...new Map(listBookcases(deps.layout()).map((b) => [b.floorId, b.floorName])).entries()].map(([value, text]) => ({ value, text }));
    fill(floorSel, floors, preferredFloor(floors.map((f) => f.value)));
    pickFloor();
    dlg.showModal();
  };
}
