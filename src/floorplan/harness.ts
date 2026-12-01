import "../styles.css";
import "../palettes/cappuccino.css";
import "./floorplan.css";
import { createFloorPlanEditor, EN_STRINGS, type FloorPlanEditor, type FloorPlanStrings } from "./editor";
import { parseFloor } from "./geometry";
import { DEFAULT_COLS, DEFAULT_ROWS, type Floor, type TemplateRef } from "./types";

// Development harness for the floor plan editor (served at /dev/floorplan.html by `npm run dev`).
// It keeps the floors in localStorage so a reload keeps your work, and shows the exact JSON the editor
// reports, which is the contract the app will store later.

const KO: FloorPlanStrings = {
  title: "평면도", add: "책장 추가", undo: "되돌리기", redo: "다시 실행", floorName: "층 이름", columns: "가로 칸", rows: "세로 칸",
  label: "이름", x: "열", y: "행", width: "너비", height: "높이", rotate: "회전", remove: "삭제",
  defaultItem: "책장", overlap: "{n}개가 겹칩니다", hint: "끌어서 이동하고 모서리를 끌어 크기를 바꿉니다. 키보드: 화살표 이동, Shift+화살표 크기, R 회전, Delete 삭제.",
  itemAria: "{label}: {x}열 {y}행, {w}×{h}", resizeAria: "{label} 크기 조절", none: "편집할 책장을 선택하세요.",
  type: "책장 종류", noType: "(선택 안 함)", missingType: "(삭제된 종류)",
};

const KEY = "mybooksort-floorplan-dev";
const TEMPLATE_KEY = "mybooksort-bookcase-dev"; // written by /dev/bookcase.html, read here so both pages share the same types

/** Bookcase types made in the template harness (id and name only); two samples when there are none. */
function loadTemplates(): TemplateRef[] {
  try {
    const arr = JSON.parse(localStorage.getItem(TEMPLATE_KEY) ?? "null") as unknown;
    if (Array.isArray(arr)) {
      const out = arr.filter((x): x is { id: string; name: string } => !!x && typeof x.id === "string" && typeof x.name === "string").map((x) => ({ id: x.id, name: x.name }));
      if (out.length) return out;
    }
  } catch {
    /* use the samples */
  }
  return [{ id: "t1", name: "3-tier (2,1,1)" }, { id: "t2", name: "3-tier (3,2,3)" }];
}
const SAMPLE: Floor[] = [
  { id: "f1", name: "1F", cols: DEFAULT_COLS, rows: DEFAULT_ROWS, items: [
    { id: "a", label: "Case A", x: 1, y: 1, w: 4, h: 1, rot: 0 },
    { id: "b", label: "Case B", x: 8, y: 1, w: 3, h: 1, rot: 0 },
  ] },
  { id: "f2", name: "2F", cols: DEFAULT_COLS, rows: DEFAULT_ROWS, items: [{ id: "c", label: "Case C", x: 2, y: 3, w: 4, h: 1, rot: 90 }] },
];

function load(): Floor[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const arr = JSON.parse(raw) as unknown;
      if (Array.isArray(arr) && arr.length) return arr.map(parseFloor);
    }
  } catch {
    /* fall through to the sample */
  }
  return structuredClone(SAMPLE);
}

const root = document.getElementById("harness") as HTMLElement;
document.documentElement.dataset.palette = "cappuccino";
document.documentElement.dataset.mode = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
document.documentElement.dataset.size = "small";
root.innerHTML = `
  <style>
    #harness { box-sizing: border-box; width: 100%; max-width: 960px; margin: 0 auto; padding: 1rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; min-width: 0; }
    #harness > * { min-width: 0; }
    .h-head { display: flex; align-items: center; gap: 0.5rem; position: relative; }
    .h-head h1 { font-size: 1.15rem; margin: 0; flex: 1; min-width: 0; overflow-wrap: anywhere; }
    #h-menu-btn { flex: none; align-self: center; min-width: 3.4rem; padding: 0.35rem 1rem; line-height: 1.2; }
    .h-menu { position: absolute; right: 0; top: calc(100% + 0.3rem); z-index: 10; min-width: 11rem; padding: 0.3rem; display: grid; gap: 0.15rem;
      background: var(--panel); border: 1px solid var(--border); border-radius: 11px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25); }
    .h-menu[hidden] { display: none; }
    .h-menu button { text-align: left; border-color: transparent; background: transparent; }
    .h-menu button:hover, .h-menu button:focus-visible { background: var(--field); }
    #h-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; }
    #h-json { overflow: auto; max-height: 18rem; background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 0.6rem; font-size: 0.8rem; }
  </style>
  <header class="h-head">
    <h1>Floor plan <em>(dev harness, not shipped)</em></h1>
    <button id="h-menu-btn" class="icon-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Menu">☰</button>
    <div id="h-menu" class="h-menu" role="menu" hidden>
      <button id="h-lang" type="button" role="menuitem">한국어</button>
      <button id="h-mode" type="button" role="menuitem">Dark mode</button>
      <button id="h-reset" type="button" role="menuitem" class="danger">Reset sample</button>
    </div>
  </header>
  <nav id="h-tabs"></nav>
  <div id="h-editor"></div>
  <details><summary>JSON output (all floors)</summary><pre id="h-json"></pre></details>
  <details><summary>Load JSON</summary>
    <textarea id="h-in" rows="6" aria-label="JSON to load"></textarea>
    <button id="h-load" class="small" type="button">Load</button> <span id="h-err" style="color:var(--danger)" role="alert"></span>
  </details>`;

let floors = load();
let active = 0;
let lang: "en" | "ko" = "en";
let editor: FloorPlanEditor | null = null;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(floors));
  } catch {
    /* ignore */
  }
  $("h-json").textContent = JSON.stringify(floors, null, 2);
}

function mount() {
  editor?.destroy();
  editor = createFloorPlanEditor($("h-editor"), {
    floor: floors[active],
    strings: lang === "ko" ? KO : EN_STRINGS,
    templates: loadTemplates(),
    onChange: (f) => {
      floors[active] = f;
      persist();
      renderTabs();
    },
  });
  persist();
}

function renderTabs() {
  const tabs = $("h-tabs");
  tabs.replaceChildren();
  floors.forEach((f, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = i === active ? "primary small" : "small";
    b.textContent = f.name || `#${i + 1}`;
    b.dataset.tab = String(i);
    tabs.appendChild(b);
  });
  const add = document.createElement("button");
  add.type = "button";
  add.className = "small";
  add.dataset.act = "addfloor";
  add.textContent = "+";
  add.setAttribute("aria-label", "Add floor");
  tabs.appendChild(add);
  if (floors.length > 1) {
    const del = document.createElement("button");
    del.type = "button";
    del.className = "small danger";
    del.dataset.act = "delfloor";
    del.textContent = "−";
    del.setAttribute("aria-label", "Remove floor");
    tabs.appendChild(del);
  }
}

$("h-tabs").addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("button");
  if (!b) return;
  if (b.dataset.tab) {
    active = Number(b.dataset.tab);
  } else if (b.dataset.act === "addfloor") {
    floors.push({ id: `f${Date.now()}`, name: `${floors.length + 1}F`, cols: DEFAULT_COLS, rows: DEFAULT_ROWS, items: [] });
    active = floors.length - 1;
  } else if (b.dataset.act === "delfloor") {
    floors.splice(active, 1);
    active = Math.max(0, active - 1);
  } else return;
  renderTabs();
  mount();
});
// Hamburger menu: language, colour mode, reset.
const menu = $("h-menu");
const menuBtn = $("h-menu-btn");
let menuOpen = false;
function setMenu(open: boolean) {
  menuOpen = open;
  menu.hidden = !open;
  menuBtn.setAttribute("aria-expanded", String(open));
}
menuBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  setMenu(!menuOpen);
  if (menuOpen) menu.querySelector<HTMLElement>("button")?.focus();
});
document.addEventListener("click", (e) => {
  if (menuOpen && !menu.contains(e.target as Node)) setMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && menuOpen) {
    setMenu(false);
    menuBtn.focus();
  }
});
const syncMenuLabels = () => {
  $("h-lang").textContent = lang === "en" ? "한국어" : "English";
  $("h-mode").textContent = document.documentElement.dataset.mode === "dark" ? "Light mode" : "Dark mode";
};
$("h-lang").addEventListener("click", () => {
  lang = lang === "en" ? "ko" : "en";
  syncMenuLabels();
  setMenu(false);
  mount();
});
$("h-mode").addEventListener("click", () => {
  const d = document.documentElement.dataset;
  d.mode = d.mode === "dark" ? "light" : "dark";
  syncMenuLabels();
  setMenu(false);
});
$("h-reset").addEventListener("click", () => {
  setMenu(false);
  floors = structuredClone(SAMPLE);
  active = 0;
  renderTabs();
  mount();
});
$("h-load").addEventListener("click", () => {
  try {
    const parsed = JSON.parse($<HTMLTextAreaElement>("h-in").value) as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    if (!arr.length) throw new Error("empty list");
    floors = arr.map(parseFloor);
    active = 0;
    $("h-err").textContent = "";
    renderTabs();
    mount();
  } catch (err) {
    $("h-err").textContent = err instanceof Error ? err.message : String(err);
  }
});

renderTabs();
mount();
syncMenuLabels();
