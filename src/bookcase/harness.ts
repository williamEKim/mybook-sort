import "../styles.css";
import "../palettes/cappuccino.css";
import "./bookcase.css";
import { createBookcaseEditor, EN_STRINGS, type BookcaseEditor, type BookcaseStrings } from "./editor";
import { makeTemplate, parseTemplate } from "./model";
import type { Template } from "./types";

// Development harness for the bookcase template editor (served at /dev/bookcase.html by `npm run dev`).
// Templates are kept in localStorage; the JSON shown is the contract the app will store later.
// The first cell of the first tier of every template pretends to hold 3 books, to try the removal warning.

const KO: BookcaseStrings = {
  name: "책장 종류 이름", numbering: "단 번호 방향", bottomUp: "맨 아래 단이 1", topDown: "맨 위 단이 1",
  quick: "빠른 구성", quickHint: "위에서부터 단마다 칸 수, 예: 3,2,3", quickBad: "1~12 사이 숫자를 1~12개, 3,2,3 처럼 입력하세요.",
  tier: "{n}단", cells: "칸 수", addTier: "단 추가", removeTier: "{n}단 삭제", moveUp: "{n}단 위로", moveDown: "{n}단 아래로",
  more: "{n}단에 칸 추가", fewer: "{n}단에서 칸 삭제", undo: "되돌리기", redo: "다시 실행",
  previewAria: "{name}: {tiers}단, 위에서부터 단별 칸 수 {counts}", tierAria: "{n}단", cellAria: "{t}단 {c}번 칸",
  legend: "단 번호: {dir}. 칸은 왼쪽에서 오른쪽으로 셉니다.", confirmRemove: "삭제하려는 칸에 책 {n}권이 있습니다. 그래도 삭제할까요?", used: "책 {n}권",
};

const KEY = "mybooksort-bookcase-dev";
let seq = 0;
const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const sample = (): Template[] => [
  makeTemplate("t1", "3-tier (2,1,1)", [2, 1, 1], newId),
  makeTemplate("t2", "3-tier (3,2,3)", [3, 2, 3], newId),
];

function load(): Template[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const arr = JSON.parse(raw) as unknown;
      if (Array.isArray(arr) && arr.length) return arr.map(parseTemplate);
    }
  } catch {
    /* fall through to the sample */
  }
  return sample();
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
    <h1>Bookcase template <em>(dev harness, not shipped)</em></h1>
    <button id="h-menu-btn" class="icon-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Menu">☰</button>
    <div id="h-menu" class="h-menu" role="menu" hidden>
      <button id="h-lang" type="button" role="menuitem">한국어</button>
      <button id="h-mode" type="button" role="menuitem">Dark mode</button>
      <button id="h-reset" type="button" role="menuitem" class="danger">Reset sample</button>
    </div>
  </header>
  <nav id="h-tabs"></nav>
  <div id="h-editor"></div>
  <details><summary>JSON output (all templates)</summary><pre id="h-json"></pre></details>
  <details><summary>Load JSON</summary>
    <textarea id="h-in" rows="6" aria-label="JSON to load"></textarea>
    <button id="h-load" class="small" type="button">Load</button> <span id="h-err" style="color:var(--danger)" role="alert"></span>
  </details>`;

let templates = load();
let active = 0;
let lang: "en" | "ko" = "en";
let editor: BookcaseEditor | null = null;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// cell id -> books; seeded for the first cell of each template, dropped when that cell is removed
let usage: Record<string, number> = {};
const seedUsage = () => {
  usage = Object.fromEntries(templates.map((t) => [t.tiers[0].cells[0].id, 3]));
};
const usageFor = (t: Template) => Object.fromEntries(t.tiers.flatMap((x) => x.cells).filter((c) => usage[c.id]).map((c) => [c.id, usage[c.id]]));

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(templates));
  } catch {
    /* ignore */
  }
  $("h-json").textContent = JSON.stringify(templates, null, 2);
}

function mount() {
  editor?.destroy();
  editor = createBookcaseEditor($("h-editor"), {
    template: templates[active],
    strings: lang === "ko" ? KO : EN_STRINGS,
    newId,
    usage: usageFor(templates[active]),
    onChange: (t) => {
      templates[active] = t;
      editor?.setUsage(usageFor(t));
      persist();
      renderTabs();
    },
  });
  persist();
}

function renderTabs() {
  const tabs = $("h-tabs");
  tabs.replaceChildren();
  templates.forEach((t, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = i === active ? "primary small" : "small";
    b.textContent = t.name || `#${i + 1}`;
    b.dataset.tab = String(i);
    tabs.appendChild(b);
  });
  const add = document.createElement("button");
  add.type = "button";
  add.className = "small";
  add.dataset.act = "addtpl";
  add.textContent = "+";
  add.setAttribute("aria-label", "Add template");
  tabs.appendChild(add);
  if (templates.length > 1) {
    const del = document.createElement("button");
    del.type = "button";
    del.className = "small danger";
    del.dataset.act = "deltpl";
    del.textContent = "−";
    del.setAttribute("aria-label", "Remove template");
    tabs.appendChild(del);
  }
}

$("h-tabs").addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("button");
  if (!b) return;
  if (b.dataset.tab) {
    active = Number(b.dataset.tab);
  } else if (b.dataset.act === "addtpl") {
    templates.push(makeTemplate(`t${Date.now()}`, `Type ${templates.length + 1}`, [3, 3, 3], newId));
    active = templates.length - 1;
  } else if (b.dataset.act === "deltpl") {
    templates.splice(active, 1);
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
  templates = sample();
  seedUsage();
  active = 0;
  renderTabs();
  mount();
});
$("h-load").addEventListener("click", () => {
  try {
    const parsed = JSON.parse($<HTMLTextAreaElement>("h-in").value) as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    if (!arr.length) throw new Error("empty list");
    templates = arr.map(parseTemplate);
    seedUsage();
    active = 0;
    $("h-err").textContent = "";
    renderTabs();
    mount();
  } catch (err) {
    $("h-err").textContent = err instanceof Error ? err.message : String(err);
  }
});

seedUsage();
renderTabs();
mount();
syncMenuLabels();
