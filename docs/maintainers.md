# Maintainer notes

Not covered yet: Stack overview; Data flow and storage; Design system map; CI and release; Guardrails; Troubleshooting and glossary; Dependency table; Language and palette sheet formats (see item F in [ROADMAP, "0.8.2 tidy"](ROADMAP.md#082-tidy-no-user-visible-change-except-grid-scroll-smoothness)).

This file records the rules and reasons behind the 0.8.2 split of `src/main.ts` into feature modules, and two CSS decisions on `#main`, where the code alone does not explain them. For the line-by-line audit before the split see [audit-0.8.2.md](audit-0.8.2.md).

## 1. Module map

Line counts are approximate, as of 0.8.2.

| File | Lines | What it owns |
|---|---:|---|
| `src/dom.ts` | 47 | Shared DOM helpers: `$` (element by id, throws if missing), `h` (element builder), `setHighlighted`, `collator`. |
| `src/toast.ts` | 77 | `toast`, `confirmDialog`, and the error path `errorText` / `fail`. Registers a document `close` listener at import (see 2.4). |
| `src/updateBanner.ts` | 117 | Update banners: desktop updater, Android release page, browser/PWA reload, and the manual check in settings (`manualUpdateCheck`). |
| `src/searchPlaceholder.ts` | 42 | `fitSearchPlaceholder`: picks a search placeholder that fits the box width. |
| `src/bookCards.ts` | 229 | List rows (`renderCard`), grid tiles (`renderTile`), the cover sprite (`installCoverSprite`), the ⋮ row menus (`rowMenus`, `rowMenuView`, `refocusRowMenu`), and `cellLabel`. DOM only; the pure parts stay in `rowView.ts` and `rowMenu.ts`. |
| `src/selectionMode.ts` | 140 | Selection bar, select all, bulk delete, restore and export. |
| `src/settingsDialog.ts` | 142 | Settings screen render and messages, folder relocation, folder warning banner, and the browser build's backup reminder, install hint and storage protection (`startWebGuards`). |
| `src/importExport.ts` | 207 | CSV import, sample import, full backup merge/replace, mobile/browser export with the Android file bridge. The backup calculations stay in `backup.ts`. |
| `src/bookDialog.ts` | 428 | Add/edit and read-only book dialog (tag input, place picker, view mode) and the card actions (`onCardAction`, `emptyTrash`). |
| `src/placesView.ts` | 457 | The Places tab: bookcase list, floor plan, bookcase window with its cell menu, arrange mode, and the moves (`moveCopy`, `moveAllFrom`). |
| `src/main.ts` | 885 | What is left (below). |

What stays in `main.ts`: the `state` object and `api`; `reload` and `sweepLocTags`; the list render (`computeHits`, `render`, `renderPinSection`, `tileGrid`); the tag bar, drawer and localized UI rebuild (`renderTagbar`, `renderActiveTags`, `setDrawer`, `rebuildLocalizedUi`, `toggleTagInQuery`); `openTutorial`; `wire` (all event wiring); `startBackNav` (Android back button); and `main` (start-up).

Imports among the split modules go one way only: `dom` ← `toast` ← the rest; `importExport` uses `settingsDialog`; `bookDialog` uses `bookCards`; `placesView` uses `bookCards` and `bookDialog`.

## 2. Split rules

### 2.1 No module imports main.ts

A split module never imports `main.ts`, so there are no value-import cycles. `main.ts` passes in what a module needs (state, `api`, `render`, `reload`) instead. This follows the deps-object pattern already used by `setupPlaceList`, `setupMoveAll` and `setupLayoutDialog` (audit section 5).

### 2.2 How state gets in

The state is always `main.ts`'s own `state` object; a module only declares the part it reads as an interface (`CardState`, `SelectionState`, `SettingsState`, `TransferState`, `BookDialogState`, `PlacesState`). Two ways to hand it over:

- Per call: `selectionMode.ts`, `settingsDialog.ts`, `importExport.ts` and `bookCards.ts` take `state` (and `api`, `render`, `reload` where needed) as function parameters.
- Bound once: `bookDialog.ts` and `placesView.ts` have too many internal functions to thread parameters through. `bindBookDialog({ state, api, reload })` and `bindPlacesView({ state, api, render, reload })` only fill the module-level `let` variables. `main` calls both after `api` is ready and before `wire`.

### 2.3 Setters, accessors and `export let`

An ES module import is a read-only live binding: `main.ts` sees the current value of an exported variable, but assigning to it is a TypeScript error. So:

- When `main` must change a module's variable, the module exports a setter: `setRenderWhere` (`bookDialog.ts`), `setOpenPlaceList`, `setOpenMoveAll`, `setOpenLayout` (`placesView.ts`). `wire` builds these windows and hands them over.
- When `main` only reads it, the module exports an accessor function: `isViewing`, `isDuplicateAcknowledged` (`bookDialog.ts`), `isCaseBoxOpen`, `isArranging` (`placesView.ts`); or the variable itself as `export let`.
- `locReport` in `importExport.ts` is `export let` because only `importExport.ts` assigns it (set at the start of a CSV import, cleared at the end). `main`'s `sweepLocTags` never reassigns it; it only reads it and updates its properties (`placed`, `cleared`), which a live binding allows.

How to choose: if code outside the module needs to assign the variable, add a setter in the module. If outside code only reads it, use `export let` when the variable is an object whose fields may change, and an accessor function when you want to keep the variable private or return a derived value (`isCaseBoxOpen` returns `caseBox?.open`). Never move a variable into `main.ts` just so it can be assigned there.

### 2.4 Import-time side effects

Two modules register document listeners when they are first evaluated, not when a function is called: `toast.ts` (capture `close`, which moves the toast out of a closing dialog) and `select.ts` (not part of the split). ES modules evaluate in import order, dependencies first, so changing the order of imports in `main.ts`, or making an earlier-evaluated module import `toast.ts`, can change the order in which these listeners are registered relative to each other and to the ones `wire` adds later. `bookDialog.ts` also looks up `#f-copies` and `#f-tags` at import, so the `index.html` body must exist before it is evaluated (the test harness sets the body before importing `main.ts`).

## 3. Where `cellLabel` lives

`cellLabel` (the localized "tier/cell" label) is in `bookCards.ts` because `renderCard` and `placeLine` (the place snippet on grid tiles) use it, and `bookDialog.ts`, `placesView.ts` and `main.ts` import it from there.

- Moving it to `placesView.ts` would make `bookDialog.ts` import `placesView.ts`, while `placesView.ts` already imports `bookDialog.ts` (`onCardAction`): a cycle.
- `places.ts` cannot hold it: it is pure and has no i18n; `placeText` takes the label function as a parameter instead.

The same label is also built separately in four places: `cellText` lambdas in `copyEditor.ts` and `placeList.ts`, and inline `t("place.cell", …)` calls in `moveAll.ts` and `whereDialog.ts`. This is a candidate to revisit in 0.8.3 (Places redesign).

## 4. Test harness (`tests/helpers/app.ts`)

The render characterization tests start the real `src/main.ts` in happy-dom. The harness only sets the app up and tears it down; it has no assertions, every `expect` stays in the test files.

- A test file starts with `// @vitest-environment happy-dom`, calls `warmUp` in `beforeAll` (so the first test does not carry the one-time module transform) and `teardown` in `afterEach`.
- `launch({ seed, storage })` puts the `index.html` body (without its script) into the document, builds the real web API on a fresh `fake-indexeddb` `IDBFactory`, runs `seed` against it, then wraps it with `counting` and mocks `../src/api` with `vi.doMock` so `main.ts` receives it. Defaults in localStorage: English, tutorial off.
- `counting` gives the same answers as the real API and only counts calls in flight. `settle()` waits until none is in flight, checks again one `setImmediate` later (a finished call may start the next), and throws after 500 rounds so a stuck app fails instead of hanging. `click` and `typeSearch` call `settle` for you.
- Every document/window `addEventListener` is recorded, and `teardown` removes each one with the same capture flag, because the window outlives one app instance.
- `crypto` is replaced with `vi.stubGlobal` (deterministic `getRandomValues` and `randomUUID`, so uids and cover colours are stable).
- `Date.now` is not mocked: the list sorts by `updatedAt` and then by id descending, so books added in order sort deterministically.
- Fake timers cover only `setTimeout`/`clearTimeout` (`vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })` in `tests/toast.test.ts`); `settle()` relies on `setImmediate`, which is not faked.
- Helpers: `book` (a `BookInput`), `text` (English UI text for a key), `el` (element by id).

Count as of 0.8.2: 427 tests in 37 files.

## 5. Checks used during the split

- Import cycles: audit section 5 used a script, `analyze.mjs`; the script is not in the repository. A quick substitute for the one rule that matters: `grep 'from "./main"' src/` must print nothing.
- Document/window listener order: ROADMAP (item 0.8.2-E(b)) records only the result, "the same as the 24-listener baseline". No script or procedure for it is in the repository. If this check is needed again, it is better turned into a script.
- Bundle size: no script; it is a manual look (also stated in `docs/release-checklist.md`). Run `npm run build` and `npm run build:web`, then `find dist dist-web -type f -printf '%s\t%p\n'` (the method of audit section 9) and compare the main `index-*.js` and `index-*.css`. Current baseline: JS 222,821 bytes (±1%), CSS 52,036 bytes. The CSS was 52,018 until `#main { position: relative }` was added (+18 on purpose, see 6.2). Re-take the baseline after a dependency update that changes the bundler output, such as dependabot's vite update.

## 6. Decision log

### 6.1 `isolation: isolate` on `#main` (0.8.2-A)

Measured on iPhone (iOS WebKit): `isolation: isolate` on `#main` cuts grid scroll stalls from about 45 to 7 frames over 34 ms per 8 s of scrolling. Keep it unless it is re-measured.

- Raw numbers, rejected candidates and the protocol are in ROADMAP item "A. Grid scroll performance" (267 books, grid, 8 s scroll: baseline 39 and 56 frames over 34 ms, with isolation 7, about the same as list view). `.tile { contain: paint }` also helped but was not used because it would clip the fixed `.row-menu`.
- Side effect: isolation puts an open ⋮ menu below the toast. The rule `#main:has(.row-menu:not([hidden])) { isolation: auto; }` lifts it only while a menu is open. Without `:has()` support only the menu/toast order degrades.

### 6.2 Hidden text needs a positioned ancestor: `#main { position: relative }`

`.sr-only` is `position: absolute`. With no positioned ancestor, the list rows' sr-only labels escaped `#main`'s overflow scroll box and stretched the document's `scrollHeight` to the length of the list, so the whole page scrolled (iPhone diagnosis: `scrollHeight` 12951 vs `innerHeight` 793). Giving `#main` `position: relative` makes it their containing block and fixed it.

- Keep `#main { position: relative }`. It makes `#main` the containing block of every absolute element inside it that has no nearer positioned ancestor, so those elements scroll with the list and no longer stretch the document. The problem returns if `#main` loses its `position` (for example a later rule overrides it).
- `tests/mainContainer.test.ts` guards only that rule (the plain `#main` rules set `position: relative` and no other position). happy-dom has no layout, so the test cannot show that the document stops scrolling; the device check below is the real test.
- Diagnosis on a device, in the Web Inspector console: `[document.scrollingElement.scrollTop, document.scrollingElement.scrollHeight, innerHeight, document.querySelector('#main').scrollTop]`. If `scrollHeight` is much larger than `innerHeight`, something escapes `#main`.
