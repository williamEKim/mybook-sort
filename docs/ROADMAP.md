# Roadmap (owned by Will)

Claude Code: read this file at the start of a task. Build ONLY what is under "Approved now" or what Will names in the message.
Everything under "Proposed" is a draft direction, not permission to build. Only Will moves items to "Approved now".

## Approved now

0.8.1-D: 폴리시 2가지. (1) 서고 배치 편집기 `저장`을 눌렀을 때 결과 피드백이 없는 문제를 고친다. 저장 성공 토스트("저장되었습니다")가 모달 대화상자 위에서도 보이게 하고, 실패는 기존 오류 표시를 유지한다. (2) 목록 보기 행에서 형식 아이콘과 ⋮ 버튼이 여러 줄 행의 한가운데에 떠 있는 것을 제목 줄에 맞춘다. 저장 데이터, id, data-act, 색 토큰은 바꾸지 않는다.

## Proposed (not approved)

Design reference: `docs/design.md` (values there win over any mockup description). Icon assets: `assets/cover-icons.svg`, `assets/cover-icons.json`.

### 0.8.0 design foundation
- A. Tokens, pastel palette, dark mode, point-font token (no layout change). Done.
- B1. Left panel, content header, mobile drawer, page title h1, `--border-strong` token. Done.
- A2. Default palette "plum". Done.
- B2. List-view rows, ⋮ menu, selection mode (bottom action bar below 1024px), active-tag chip, Places tab header. Done.
- C1 (done). Book-info dialog (read-only detail view, buttons layout A: right [닫기][수정], no delete), add/edit dialog and form (footer layout, required `*`, errors after input, duplicate warning with `--warn`), button semantics (docs/design.md section 6, including the places listed in the 0.8.0 A report: #s-close, #help-close, layer tabs, layout-mode toggle, cell-align menu, layout dialog tabs), `--warn` token with 4.5:1 text contrast. Done.
- C2 (done). Settings (section titles, labels stacked on top, equal-width backup buttons, accordion rows, scroll shadow), layout editor and Places tab button semantics (#s-close secondary; layout dialog tabs, layer tabs, floor-plan layer tabs, arrange-mode toggle, cell-align menu: selected = tonal `--sel`; only "add shelf" primary), toast (bottom; above the selection bottom bar below 1024px), empty states (icon + title + description + action). Done.

### 0.8.1 grid view and generated covers (single release with 0.8.0)
Release plan: no separate 0.8.0 tag. Everything in 0.8.0 (A-C2) and 0.8.1 ships as one release, version bumped from 0.7.0 straight to 0.8.1 (Will checks that `npm run bump` accepts an explicit version). For urgent fixes before that, branch a hotfix from `v0.7.0`. Before releasing: device pass (iPhone PWA, Android APK, desktop app, light/dark, backup/restore, selection mode, toast).
- A0. Polish: softer focus ring (no ring for script-moved focus after pointer use), smaller scroll shadows, settings accordion bottom line and section spacing. Done.
- A. Done. Grid view (list/grid toggle, default grid, remembered), generated covers (six pastel pairs by book-id hash, title/author typography, document-style card for e-docs), pinned section, ⋮ menu and selection mode in the grid, search snippet only for hidden-field matches.
- B. Done. Cover icons: sprite from `assets/cover-icons.svg` (PWA precache), tag → icon mapping JSON with aliases, title/author keyword fallback, hash pick (uid) when a genre has several icons. Done (22 genres, inline sprite, 3-line cover titles).
- C (done: checked on desktop and iPhone, light and dark; no color value change). Re-evaluate the cover color pairs against plum: text/icon contrast already passes; the open point is cover-vs-background separation in light mode (butter 1.13). Values are decided by Will/Claude chat after B is visible, then sent as a short addendum. The paper-grain texture (docs/design.md 2.4) is deferred until after the release.
- D. Polish: layout editor `저장` feedback (success toast visible above the modal dialog) + list row icon/⋮ alignment to the title line. **Approved now.**

### 0.8.2 data
- E-doc / e-book storage, reference-first (link/path + metadata; file attach only where storage allows; PWA is limited).
- Optional user-set cover reference `cover_url` (data model, CSV/JSON/Rust parity, CSP `img-src`, privacy, offline behaviour). Must land before the 1.0.0 schema freeze.
- Tag sort in cell sorting. Initial-consonant (초성) search for the full-edit popup.
- Backup/restore verification hardening.

### 0.9.0 stabilise
- Apply public feedback. Accessibility pass (focus rings, contrast test, keyboard use, aria).
- Performance with 5,000-10,000 books.
- Split `src/main.ts` into modules (behaviour unchanged, tests first).
- Playwright end-to-end tests in CI (turn the one-off browser checks into `tests/e2e/`).
- Small motion polish (icon swap blur, `prefers-reduced-motion`).

### 1.0.0 promise
- Backup/DB schema frozen with migration tests. CONTRIBUTING + issue templates. Tutorial screenshots. Re-apply for code signing when there is public usage.

## Ideas (not planned, do not build)

- Persist sort and format filter (today memory only; `mybooksort.viewMode` is the only saved view setting).

- HTTP (LAN) clipboard: the CSV/backup copy path copies after an `await`, so the fallback copy can miss the user-gesture window on iOS. Only affects non-HTTPS testing. Consider copying synchronously in the gesture.
- Soft-keyboard-aware toast (VisualViewport) once the keyboard overlap is confirmed on devices.
- Layout editor: long names overflow narrow bookcase cells (pre-existing).
- Arrange mode (`ARRANGE_ENABLED=false`) buttons were not visually verified in C2.
- Unused after B2: `.pin-btn` CSS rules (3), locale keys `search.matchedIn` and `field.*`. Clean up separately.
- Keyboard access to the book-info view (a title button, or a focusable row); today only the location button and the Places tab open it. Also mobile Tab order below 1024px, arrow-key navigation in the selection bottom bar, ⋮ menu vs back navigation, and DOM-level tests (happy-dom, dev dependency). Fits the 0.9.0 accessibility pass.
- Mobile (<640px) page-title row padding polish.
- Book-info/edit dialog: on browsers where tapping Cancel does not move focus (iPhone Safari), the required-title error can flash briefly before the dialog closes. Suppress the error when Cancel is pressed.
- Add the book cover to the book-info dialog once generated covers exist (0.8.1).
- Palette selection in settings (plum default, cappuccino, slate; further variants B "slate-night" and C "cocoa" from the design canvas). Variants that change button shape (filled / tonal / ink) or pin icon shape (filled / outline) would need extra tokens such as `--accent-border`; build only when a variant is actually adopted.
- Paper-grain texture token (`--paper-grain`, `--paper-grain-opacity`), see docs/design.md 2.4. Static PNG tile, background only, evaluated in 0.8.1.
- Places tab ignores the format filter now (0.8.0 B1). Consider a notice or chip when a `#tag` filter is active on the Places tab.
- Tablet (641-1023px) layout check: drawer plus 2-3 column grid.
- Left panel: tag search or collapsible tag list if the tag list gets long.
- Whether the format segmented button should use `--border-strong` like inputs.
- First-paint colors: `theme-color` in scripts/pwa-plugin.ts and `manifest.webmanifest` still use the old `#f1ede8`. Align with plum `--bg` (light `#f6f1ee`, dark `#1d1a1f`) to avoid a color flash before CSS loads (check the PWA install splash too).
- Text selection (`::selection`) color token; currently the browser default.
- Accent usages left unchanged in A2 (pinned section tint, place/book pinned fills, checkbox, info banner, floorplan/bookcase strokes): re-check them in 0.8.1 once covers exist.
- Multiply blending (only useful once book covers exist).
- Sync between devices (stays manual via CSV/backup for now).
- Online cover lookup (needs a book API; scraping is not viable) and a settings action to fetch covers.
- Literal-style hover fan-out of covers.
- Korean README.
- snippet 끝 공백 trim 시 하이라이트 위치가 어긋나는 문제 수정
- `-#tag` 제외 검색에 대한 테스트 추가
- `.wh-grid`의 opacity 처리 검토
- 사용하지 않는 locale 키 `select.none` 제거
- `#sample` 검색이 접두사로 매칭되어 `samples`, `sample-x` 같은 태그도 잡히는 문제 (샘플 삭제·검색 시 충돌 가능)
- 목록 개수 표기의 복수형 ("1 items")
- Places 탭 칩의 긴 이름 말줄임 처리
- KS X 1001 밖의 희귀 한글이 폴백 폰트로 표시됨 (Pretendard 서브셋 한계). 필요하면 서브셋 범위 확대 검토
- UI에 새 글자를 추가했을 때 서브셋에 없는 문자를 잡아내는 검사 (scripts/make-font-subset.sh의 누락 문자 보고를 테스트나 CI로 승격)
- scripts/check-web-build.mjs에 sw.js 프리캐시에 woff2(그리고 cover-icons.svg)가 있는지 확인하는 항목 추가
- .gitignore에 assets/fonts-src/ 추가 (원본 폰트 실수 커밋 방지)
- CLAUDE.md에 "계획과 질문은 한국어로, 코드·경로·명령은 원문 그대로" 한 줄 추가
- CLAUDE.md에 "시각 기준은 docs/design.md, 시안과 충돌하면 문서가 우선" 한 줄 추가
- docs/web-deploy.md에 `release` Environment 승인 단계와 CI 대기 순서 추가 (README와 일치시키기)
- README "Releasing"에 Cargo.lock 확인 단계 추가, bump 스크립트의 `git push --tags` 안내를 `git push origin vX.Y.Z`로 정리
- Tauri 업데이트로 Android 빌드의 AGP 9 deprecated 옵션(`android.newDsl=false` 등, AGP 10에서 제거 예정) 해소 확인. 업데이트 후 CI android job의 경고 재확인
- CI android job에 Gradle 배포판/의존성 캐시 추가 (빌드 시간 단축, `.github/` 수정 필요)

## Rules for this file

- Claude Code may propose edits to "Ideas" in its reply, but never edits this file. Will edits it.