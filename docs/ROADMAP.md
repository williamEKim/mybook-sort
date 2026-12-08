# Roadmap (owned by Will)

Claude Code: read this file at the start of a task. Build ONLY what is under "Approved now" or what Will names in the message.
Everything under "Proposed" is a draft direction, not permission to build. Only Will moves items to "Approved now".

## Approved now

0.8.2-A: 그리드 보기 스크롤 성능 개선. 먼저 측정(iPhone, 서재 267권 중 종이책 130권에서도 끊김)하고, 후보를 하나씩 시험해서 효과가 측정되는 것만 남긴다. 카드의 겉모양(색, 크기, 아이콘 불투명도), 동작, id, data-act, 접근성 속성은 바꾸지 않는다. 문서 수정과 정리(리팩터링)는 이 항목이 아니다.

0.8.2-A 상태: 구현·검증 완료, Will의 iPhone 확인 통과(커밋 66d66f6, main에 병합됨: bd81607 PR #20). 변경은 `src/styles.css`의 `#main`에 `isolation: isolate` 한 줄과, ⋮ 메뉴가 열린 동안만 `isolation: auto`로 푸는 `:has()` 규칙 한 줄. 이 단계에서 더 할 일은 없다. 결정 기록은 `docs/maintainers.md` 6.1에 적었다(0.8.2-F).

0.8.2-B: 완료. Will이 GitHub 웹에서 `.github/workflows/release.yml`의 `includeUpdaterJson`을 `uploadUpdaterJson`으로 바꾸었고, 경고가 사라진 것을 확인했다.

0.8.2-C: 감사(읽기 전용). 코드, 설정, 워크플로, 의존성은 바꾸지 않고 새 파일 `docs/audit-0.8.2.md` 하나만 작성한다(브랜치 claude/audit). 내용은 아래 0.8.2 C절의 항목에 더해, 삭제 후보는 근거와 확신도를 붙인 표로 모아 Will이 결정할 수 있게 한다. 삭제, 수정, 정리는 이 항목이 아니다(E에서 Will이 승인한 것만 한다).

0.8.2-C 상태: 작성 완료(`docs/audit-0.8.2.md`, 커밋 eb80c4e, 브랜치 claude/audit). 11절 결정 표의 O/X는 Will이 채운다. 그 결과가 E의 삭제 범위가 된다.

0.8.2-E1: 안전한 정리(감사 `docs/audit-0.8.2.md` 11절에서 Will이 O로 승인한 1~8번 중 아래 항목만, 브랜치 claude/cleanup-dead). (1) `src/styles.css`의 `.pin-btn` 규칙 4개, (2) `#where-dialog`와 `.wh-sec`, (3) 로케일 키 `search.matchedIn`, `field.title/author/publisher/tags/description`, `select.none`, `toast.exportedN`, `where.none`, `where.title`(en.json·ko.json 양쪽), (4) `src/main.ts`의 `dupKey`를 `src/library.ts`의 `dedupeKey` 사용으로 교체(본문이 같아 동작 불변), (5) 위 삭제와 직접 관련된 README 문장 2곳(고정 버튼 설명, "Matched in" 줄). 앱의 모양과 동작은 바뀌지 않는다. 정리 모드 코드, `legacy/palettes`, 작은 중복 정리(감사 4절 #2~#6, `main.ts` 분리 때 함께), 저자 `N/A` 중복 경고 수정(감사 B1, 동작이 바뀌므로 0.8.2 릴리스 뒤 별도 커밋)은 이 항목이 아니다. `docs/design.md`와 `docs/ROADMAP.md`의 해당 문장은 Will이 채팅에서 받아 직접 반영한다.

0.8.2-E1 상태: 완료, main에 병합됨(PR #21, 25fdb83). 번들: JS 222,100바이트, CSS 52,018바이트.

0.8.2-D(1): 렌더 경로 특성화 테스트(브랜치 claude/render-tests). `happy-dom`은 Will이 개발 의존성으로 설치했고 번들 크기가 E1 결과와 같음을 확인했다. Claude Code는 `tests/` 아래에 새 테스트 파일만 추가한다(파일마다 `// @vitest-environment happy-dom`). `src/`, `vite.config.ts`, `package.json`, 잠금 파일은 바꾸지 않는다. 테스트는 지금의 동작을 그대로 기록하는 것이고, 동작을 고치거나 개선하지 않는다. 대상은 감사 6.4절의 목록(목록·그리드·휴지통 렌더 분기, 선택 모드, `#list` 클릭 위임, 카드 DOM 구조, 토스트를 먼저, 이어서 책 대화상자·위치 탭·설정). `main.ts`를 `src/` 변경 없이 불러올 수 없으면 멈추고 방법을 보고한다. D(2) 기기 확인표는 채팅에서 Will과 만든다.

0.8.2-D(1) 상태: 완료, main에 squash 병합됨(5ede6a8). `tests/` 아래 새 파일 9개(하네스 `tests/helpers/app.ts` 1개, 테스트 8개), `src/`·`vite.config.ts`·`package.json`은 바뀌지 않았다. 테스트 323개 → 426개(36파일, D(1) 102개 + 메뉴 닫힘 보강 1개), 번들은 E1과 같다(JS 222,100 / CSS 52,018). 하네스는 `../src/api`(`vi.doMock`)와 `../src/main.ts`(진입점)만 참조하므로 E에서 이 둘의 위치가 바뀔 때만 고친다. 고정한 현재 동작(`// current behavior:`): 고정된 책은 150개 페이지에 세지 않음, 형식 필터만으로 결과 0개일 때 안내문은 지우라고 하나 버튼 없음, 휴지통 행도 `viewable` 클래스를 가지며 클릭 처리기만 막음, 위치 탭 8권 이하 칸의 숨은 "N more" 문구가 음수(`src/main.ts:481`, CSS `.pv-clip`이 숨겨 노출 경로 없음; 0.8.2 릴리스 뒤 B1과 함께 문구 생성 자체를 막는 수정을 테스트와 같이 한다). 테스트하지 못한 것: 대화상자 포커스 가두기·Esc 닫기·scrollTop 초기화, `clampCell`과 평면도 좌표, CSS로 정해지는 표시(`data-web`, `.web-only`), 토스트의 다음 프레임 지연. 이 항목들은 D(2) 기기 확인표(`docs/device-checklist.md`)가 맡는다. 기기 확인 "전"은 E 시작 전에 채운다.

0.8.2-E(a) 상태: 완료, main에 병합됨(브랜치 claude/split-main-a, 단계별 커밋 88d4b75, 38fa399, 9073ebc, e0289e8, e1905e0). 감사 2.4절 1~5단계: `src/dom.ts`, `toast.ts`(errorText/fail 포함), `updateBanner.ts`, `searchPlaceholder.ts`, `bookCards.ts`. `src/main.ts` 2,559 → 2,086줄. 번들 JS 222,130 / CSS 52,018, 테스트 36파일 426개 그대로. 기기 확인은 병합 전에 7개 + 업데이트 확인 버튼으로 마쳤다.

0.8.2-E(b) 상태: 완료, main에 병합됨. 6~7단계(선택 모드 `selectionMode.ts`, 설정 `settingsDialog.ts`, 가져오기·내보내기 `importExport.ts`; 커밋 9e40eaa, bb5e480, 병합 cc6f26a)와 8~9단계(책 대화상자 `bookDialog.ts`, 위치 보기 `placesView.ts`; 커밋 79eb1fb, 67487ce). `src/main.ts` 2,559 → 885줄. 번들 JS 222,831 / CSS 52,018(E(b) 당시 값, 현재 기준선은 아래 "0.8.2 기준선"), 테스트 36파일 426개 그대로, 값 import 순환 0, document/window 리스너 순서 24개 기준과 같다. 8·9단계는 모듈 변수 접근을 `bindBookDialog`/`bindPlacesView`, setter 4개, 접근 함수 4개(`isViewing`, `isDuplicateAcknowledged`, `isCaseBoxOpen`, `isArranging`)로 풀었다(이 방식의 규칙은 `docs/maintainers.md` 2.3에 적었다: 읽기만 하는 변수는 `export let` 또는 접근 함수, 대입이 필요하면 setter). 기기 확인(8~9단계 그룹, 6~7단계 그룹, 기준 7개)은 병합 전에 통과했다. 정리 모드 코드는 삭제 없이 그대로 옮겼다(감사 11절 10번 미결정).

0.8.2-E 마무리 상태: 완료, main에 병합됨(브랜치 claude/e-cleanup, 커밋 584618c, ef46ea9). 주석 정리(`src/importExport.ts`, `src/placesView.ts`, `scripts/check-web-build.mjs`, 테스트 머리 주석 7곳)와 문서 불일치 정리(README D1·D2·D7: 그리드/목록 선택은 이 기기에만 기억되고 백업에 들어가지 않음, `src/`·`tests/` 줄, 기본 팔레트 문장; `docs/release-checklist.md`의 `assets/fonts-src`는 `.gitignore`에 있음). `cellLabel`은 `src/bookCards.ts`에 둔다(`placeLine`·`renderCard`가 쓰고, `placesView.ts`로 옮기면 `bookDialog.ts`와 순환이 생긴다; 0.8.3에서 다시 본다). CLAUDE.md에는 `main.ts` 구조 설명을 추가하지 않았다(구조 설명은 `docs/maintainers.md`가 맡는다). 번들 변화 없음.

0.8.2 영어 백업 버튼 라벨·D8 상태: 완료, main에 병합됨(브랜치 claude/label-backup-save). `src/locales/en.json`의 `settings.backup.save`를 "Save full backup to device"(아이폰에서 두 줄)에서 "Save full backup"으로 바꿨다("Download full backup"은 폭을 조금 넘겨 두 줄이 되어 기각; 커밋 201581d → 4000929). ko는 그대로. D8: `.github/workflows/release.yml`의 아이폰 안내 3번 문장(전체 백업 안내)을 Will이 직접 편집했고 **Save full backup** 이름으로 맞췄다. 아이폰 프리뷰(영어 UI)에서 세 버튼이 한 줄로 같은 높이임을 확인했다.

0.8.2 스크롤 버그 상태: 완료, main에 병합됨(브랜치 claude/fix-main-overflow, 커밋 7d1af48, eb34c41). 증상: 목록 보기에서 바깥 층이 스크롤된다(이전 버전에도 있었음). 원인: `.sr-only`(`position: absolute`)가 positioned 조상 없이 `#main`의 스크롤 밖으로 빠져 문서 `scrollHeight`를 목록 길이만큼 늘렸다(iPhone Safari 웹 인스펙터 `[scrollTop, scrollHeight, innerHeight, #main.scrollTop]` = `[353, 12951, 793, 405]`, `#main`에 `position: relative`를 주면 `[0, 793, 793, 0]`). 처음 세운 가설(`#main`의 scroll chaining)은 틀렸다. 수정: `#main { position: relative }` 한 줄과 주석. 방어선: `tests/mainContainer.test.ts`(규칙 하나만 확인; 레이아웃은 못 봄). 결과: CSS 52,018 → 52,036, JS 222,821 그대로, 테스트 427개(37파일). 프리뷰 실기기 확인 통과(`[0, 695, 695, 0]`, Safari 탭이라 `innerHeight`가 작음). 그리드·"전체" 탭에서 재현되었는지는 확인하지 못했다(`.tile .row-more { position: relative }` 때문에 그리드는 원래 갇혀 있을 것으로 예측).

0.8.2-F 상태(첫 판): 완료, main에 병합됨(커밋 8b2e3e3, 2f09597, 4eb183c). `docs/maintainers.md`(영어, 101줄): 모듈 지도, 분리 규칙(bind·setter·접근 함수·`export let`, import 시점 부수효과), `cellLabel` 자리, 테스트 하니스, 분리 때 쓴 검증과 기준선, 결정 기록(`isolation`, `#main { position: relative }`). 아래 F 목록의 (3)과 (9)에 해당하고, (1)(2)(4)(5)(6)(7)(8)(10)은 아직 없다(문서 맨 위 `Not covered yet` 줄에 이름으로 적혀 있고 이 파일의 "0.8.2 tidy" 절로 링크한다). 한국어본은 만들지 않았다(영어본이 기준; 필요하면 나중에 영어본을 번역).

0.8.2 기준선(현재): JS 222,821바이트(±1%), CSS 52,036바이트, 테스트 427개(37파일), 값 import 순환 0, document/window 리스너 순서 24개 기준(절차·스크립트는 저장소에 없음). dependabot #24(setup-node 7.1.0 → 7.2.0)와 #25(vite 8.4.0 → 8.4.1)를 머지한 뒤 다시 쟀고 같았다(`dist`·`dist-web` 모두 JS 222,821 / CSS 52,036, 테스트 427개 통과, `tsc`·빌드·`check-web-build` 통과). 기준선은 그대로 유지한다. 방법은 `docs/maintainers.md` 5절.

0.8.2 릴리스까지 남은 일: (1) 결정: B2(`release.yml`의 `workflow_dispatch`). setup-node 7.2.0은 CI에서만 검증되었고 릴리스 빌드(`release.yml`)는 태그를 달 때 처음 실행된다. (2) F의 나머지 8개 절(위 F 상태)을 0.8.2 전에 쓸지 릴리스 뒤로 미룰지 결정(릴리스를 막지는 않는다는 것이 제안). (3) README.md 159행 부근 "saved on this computer" 문장이 오래되었다(확인 후 수정). (4) 버전 올리기(0.8.1 → 0.8.2)와 릴리스 노트. (5) 실제 릴리스 빌드에서 기기 확인 ★ 전체 "후"(업데이트 배너, Tauri 업데이터, Android 릴리스 배너, Esc·뒤로가기 포함, 목록 보기 바깥 층이 스크롤되지 않는지 포함). (6) 태그와 push는 Will이 직접 한다. (7) 별도 검토: `Cargo.lock`의 yanked 경고(sha2, pin-project-lite). B1(저자 `N/A` 중복 경고)과 위치 탭 "-5 more" 수정은 0.8.2 릴리스 뒤에 테스트와 함께 한다.

## Proposed (not approved)

Design reference: `docs/design.md` (values there win over any mockup description). Icon assets: `assets/cover-icons.svg`, `assets/cover-icons.json`.

### Order and reasoning (set after the 0.8.1 release)
1. 0.8.2 "tidy": grid scroll performance, then audit, safety net, cleanup (including the `src/main.ts` split, moved up from 0.9.0), then the maintainer guide. No user-visible change except smoother scrolling. No schema or UI changes in this release.
2. 0.8.3 "Places": redesign of the Places tab (design first, then build on the cleaned-up structure).
3. 0.8.4 "data": e-doc/e-book storage, `cover_url`, and the other data items (was 0.8.2).
4. 0.9.0 "stabilise", then 1.0.0.
Why cleanup before Places: the Places view lives in the same large files the cleanup will split, so building it first means rewriting it twice. Why cleanup after the performance fix: the fix touches the card render and CSS only, and its before/after numbers become part of the audit. Why not combine cleanup with data work: schema changes and behaviour-preserving refactors must not share a release, or a regression cannot be traced.

### Released
- 0.8.1 (includes all of 0.8.0; no separate 0.8.0 tag): plum palette, new layout, list rows and ⋮ menu, selection mode, book-info view and forms, settings, toasts, empty states, focus ring polish, grid view with generated covers and genre icons, layout editor save toast, list row alignment. Details and values: `docs/design.md` (sections 2-7). For urgent fixes branch a hotfix from the `v0.8.1` tag.

### 0.8.2 tidy (no user-visible change except grid scroll smoothness)
- A. Grid scroll performance. Measure first, then fix.
  - Report (Will): scrolling the grid stutters on iPhone with 267 books (130 paper books also stutter), so the cost is per card, not a huge list. The grid renders up to 150 cards at once.
  - Protocol: with 6, 150 and 600 books, record a scroll in Safari Web Inspector (iPhone) or Chrome Performance with 6x CPU throttle; note scripting vs style/layout vs paint vs composite time and dropped frames. Compare list view as a baseline.
  - Candidates to test one at a time (keep what measurably helps): (1) `.cover-icon` uses `transform` + `opacity` on every card, which can create a compositing layer per icon; replace with `inset: 0; margin: auto` and a pre-mixed color; (2) `contain: content` on `.tile`; (3) `content-visibility: auto` with `contain-intrinsic-size` on `.tile` (supported in newer Safari, harmless elsewhere); (4) one `<use>` shadow tree per card is the most expensive part on some WebKit builds: try cloning the symbol paths once into each icon or a CSS mask; (5) check scroll/resize listeners, `IntersectionObserver` and layout reads in the render path; (6) lower the first page size of the grid ("더 보기" step) if rendering itself is the cost; (7) e-document cards draw ruled lines with `repeating-linear-gradient`, which can be costly to paint on many cards.
  - Result (iPhone, iOS 27.2.1, Web Inspector attached, grid, 8 s scroll, 267 books): baseline frames >34 ms 39 and 56, p95 50 and 53 ms, max 76 and 78 ms. `#main { isolation: isolate }` alone: >34 ms 7, p95 29 ms, max 46 ms, about the same as list view (6 / 29 / 45). `.tile { contain: paint }` also helped (11 / 33 / 55) but would clip the fixed `.row-menu`, so it was not used. No effect: `.cover { contain: paint }`, `.cover { overflow: visible; border-radius: 0 }` (also changes the look), hiding everything inside `.cover` (so candidates (1), (4), (7) were dropped). Keeping only 30 cards also fixed it, so the cost grows with the number of cards. The Layers panel could not be used to count layers (it did not refresh).
  - Side effect and fix: `isolation` on `#main` puts an open ⋮ menu (z-index 60) below the toast. A rule `#main:has(.row-menu:not([hidden])) { isolation: auto }` releases it only while a menu is open. Headless before/after screenshots are pixel-identical. Needs `:has()` (iOS Safari 15.4+, Chromium 105+); without it only the menu/toast order degrades, as in the existing `docs/design.md` policy.
  - Not tested: candidates (2) and (3) on `.tile` as written (`.cover` variants had no effect), (5), and (6) first page size. Revisit (6) only as a separate decision if grid smoothness is not enough on a larger library.
  - Done when: before/after numbers are in the report, no dropped-frame regression in list view, and the grid scrolls smoothly on the iPhone at the library size where it stuttered.
- B. Release workflow (`.github/workflows/release.yml`). Checked against the pinned action (`tauri-apps/tauri-action@1deb371…`, v1.0.0, already pinned to a commit): `includeUpdaterJson` is not an input of that version, so GitHub ignores it and warns. The real input is `uploadUpdaterJson` (default `true`), so renaming `includeUpdaterJson: true` to `uploadUpdaterJson: true` removes the warning with no change in behaviour (latest.json was already being uploaded by default). That one-word change is all of B. Not doing now: a Gradle cache for the android job (the Android project is generated during the build, so there is no Gradle file in the repo to key a cache on; revisit only if the job time hurts), and the AGP 9 `android.newDsl=false` re-check (after the next Tauri update). Claude Code may edit `release.yml` for this one line only when Will says so in the message.
- C. Audit (read-only, no code changes). Claude Code writes `docs/audit-0.8.2.md` with: file inventory and line counts; a section map of `src/main.ts` (what each region does, what it reads and writes); unused exports, CSS selectors, locale keys, assets and scripts; duplicated logic; import cycles; which behaviour is covered by which test and which only by manual checks; dependency list with why each exists; each CI job and step annotated (what it checks, what fails it, who edits it). Will reviews the audit and decides what gets removed.
- D. Safety net before refactoring. (1) Characterization tests for the render paths that matter (list, grid, trash, selection mode, places, dialogs) using DOM-level tests. `happy-dom` as a dev dependency is approved by Will on the condition that it affects development only: it is added under `devDependencies`, is imported only by files under `tests/` (selected per test file with `// @vitest-environment happy-dom`, so the existing tests keep their environment), and `npm run build`, `npm run build:web` and the bundle size are unchanged. Report the bundle size before and after. The `package.json` and lockfile change is made by Will. (2) A written device checklist (iPhone PWA, Android APK, desktop app, light/dark, backup/restore, selection mode, toast) that Will runs once before and once after the cleanup. Full Playwright end-to-end tests in CI stay in 0.9.0.
- E. Cleanup and split. Behaviour unchanged.
  - Split `src/main.ts` into feature modules (list/grid render, rows and menus, dialogs, places view, settings, backup, search wiring). Pure logic stays in the small pure files that already exist; DOM wiring moves out of `main.ts` next to its feature. One module per commit, tests green after each.
  - Rules to keep the abstraction level the same, so Will and any maintainer read it the same way: tokens stay CSS variables defined per palette file under `src/palettes/` and checked by `tests/palettes.test.ts`; locales stay flat JSON keys with ko/en parity tests; ids, `data-act` names, storage keys and token names are not renamed; `docs/design.md` remains the source of truth for values.
  - Abstraction policy (agreed with Will): by default no new framework, state library, component layer or other new abstraction. If one would clearly pay off for optimisation or developer convenience, Claude Code or the chat proposes it and Will approves each case before it is built. A proposal states: what changes; the benefit with evidence (a measurement or the duplication it removes); cost and risk; whether it can be undone; the alternative. Approved cases go into the decision log of `docs/maintainers.md`. Nothing in this class is changed without approval.
  - Remove dead code found by the audit and approved by Will: the items Will marks O in the decision table of `docs/audit-0.8.2.md` section 11 (the audit found 4 `.pin-btn` rules, not 3: `styles.css` 135, 136, 722, 723; plus `#where-dialog`, `.wh-sec`, and 10 locale keys). Legacy palettes in `legacy/palettes/` (cappuccino, slate) stay unless Will decides to drop them: they are the starting point for the palette-selection idea below, and git history keeps them either way.
  - Small chores: check-web-build checks that `sw.js` precache includes the woff2 files; CLAUDE.md lines ("plans and questions in Korean, code/paths/commands verbatim" and "visual reference is docs/design.md; it wins over mockups"); `docs/web-deploy.md` gains the `release` Environment approval step and the CI wait order (match the README); README "Releasing" gains the Cargo.lock check and the bump script's `git push --tags` hint becomes `git push origin vX.Y.Z`.
- F. Maintainer guide (after E, so it describes the final structure). `docs/maintainers.md`, written from the audit and the real files, then reviewed in chat for clarity: (1) stack and how the parts fit (Tauri shell and Rust core, TypeScript front end, PWA and service worker, Android build, scripts in shell/Python and what each is for); (2) data flow, storage and the CSV/JSON/Rust parity rule; (3) module map after the split; (4) design system map: tokens, palette files, locales, cover system (uid hash, icon mapping JSON, sprite), `docs/design.md` and the tests that enforce them; (5) CI and release, every workflow job annotated, the release procedure (bump, tag, `release` Environment approval, publish), web deploy; (6) guardrails (CLAUDE.md, hooks, protected files); (7) troubleshooting (service worker cache, PWA first paint, LAN HTTP clipboard) and a glossary; (8) a dependency table for all three toolchains (`package.json`, `Cargo.toml`, Python scripts): name, purpose, whether dev-only, replaceable or not; (9) the decision log for approved abstraction changes (see the policy in E); (10) the sheet formats and procedures for the language and palette makers (see 0.9.0), written down before the tools are built. Status: first version done (modules, split rules, `cellLabel`, test harness, checks, decision log for `isolation` and `#main { position: relative }`); the other sections are still open (see the status under Approved now).
- Release 0.8.2 when A, D and E are done and the device checklist passes before and after.

### 0.8.3 Places redesign (design first)
Reported problems (0.8.1 review): the bottom of the Places tab (`1F...` and `위치 미지정`) still shows books as old round buttons, which breaks design integrity; the filter that the other tabs have is gone from Places; each floor's bookcase view is an expand/collapse block.
Direction from Will:
- Use the same look as the library: unassigned books ("위치 미지정") use the same row and card components, with the `리스트 | 그리드` toggle.
- Remove the per-floor expand/collapse bookcase views. Clicking a bookcase on the floor plan opens the bookcase display that already appears for that click, and that becomes the way to see a shelf.
- Bring a filter back and decide where it sits.
Open design decisions (resolve in a mockup on the design canvas before any build):
1. Where the bookcase display appears: beside the plan on desktop, bottom sheet or dialog on phones.
2. What remains below the plan once the floor sections are gone: only the unassigned list, or also a compact floor summary.
3. What the filter controls apply to (books inside the shown bookcase and the unassigned list; the plan itself is not filtered) and whether shelves without matches are dimmed.
4. Whether sort and selection mode exist in Places, and whether the active `#tag` chip appears there (see the Ideas note on the tag filter).
5. Reuse: the row, tile, ⋮ menu, snippet and selection code must be shared with the library, not copied; this is why the cleanup comes first.
Mockups (design canvas, "위치 탭 A / B / C"): Will chose **A, the side panel**. Decisions 1-3 are set by it: the bookcase display is a right-hand panel (about 380px) beside the plan on desktop and a bottom sheet on phones; below the plan only the unassigned list remains (grid or list toggle); one filter row applies to the panel's books and the unassigned list, the plan is not filtered. Still open: decision 4 (selection mode, active `#tag` chip; sort is shown), the 641-1023px layout where the panel is tight, and dimming shelves without matches (not shown in A).
Then build: new `design.md` section, an approved prompt, tests for the pure parts (which books belong to which shelf, filter results), the layout editor and floor-plan behaviour unchanged.

### 0.8.4 data (was 0.8.2)
- E-doc / e-book storage, reference-first (link/path + metadata; file attach only where storage allows; PWA is limited).
- Optional user-set cover reference `cover_url` (data model, CSV/JSON/Rust parity, CSP `img-src`, privacy, offline behaviour). Must land before the 1.0.0 schema freeze.
- Tag sort in cell sorting. Initial-consonant (초성) search for the full-edit popup.
- Backup/restore verification hardening.

### 0.9.0 stabilise
- Contributor tooling (first item; needs the stable token and locale structure from 0.8.2-E; formats are written down in 0.8.2-F). Both makers are Python scripts using only the standard library, run from `scripts/`, and never fix values silently.
  - Language maker. A TSV/CSV sheet: key, ko, en, one column per extra language, notes (context, length limit, placeholder meaning such as `{n}`). `export` builds the sheet from the current locale files (always from the source of truth, so added or changed keys appear); `apply` turns a filled column into `src/locales/<code>.json` and reports missing keys, leftover keys, placeholder mismatches and over-length strings. Characters missing from the font subset are reported (turns the font-subset check in Ideas into a real step). A new language file is a new file by nature; registration should need no code edit (the language list is read from the locale files), and if that is not possible it is a one-line edit. Plurals and grammar rules are out of scope; use separate keys.
  - Palette maker. A sheet with token name, light value, dark value and the six cover pairs (background/foreground). `generate` writes `src/palettes/<name>.css`, fills the compatibility variables (`--panel`, `--raised`, `--field`, `--chip`, `--border`, `--accent`, `--accent-text`, and the rest of the legacy set) from the base tokens, then runs the same contrast checks as the tests (text 4.5, borders and focus ring 3, warn, toast, cover text and icon) and prints a table of failing pairs. With two or more palettes the settings palette picker appears (see Ideas).
- Apply public feedback. Accessibility pass (focus rings, contrast test, keyboard use, aria).
- Performance with 5,000-10,000 books (the 0.8.2-A measurements are the starting point).
- Playwright end-to-end tests in CI (turn the one-off browser checks into `tests/e2e/`).
- Small motion polish (icon swap blur, `prefers-reduced-motion`).

### 1.0.0 promise
- Backup/DB schema frozen with migration tests. CONTRIBUTING + issue templates. Tutorial screenshots. Re-apply for code signing when there is public usage.

## Ideas (not planned, do not build)

- Layout editor save failure message (`#ly-msg`) sits at the bottom of the scrolling dialog body and can be off screen; show errors as a toast too.
- 641-1023px with selection mode on and a dialog open: the dialog toast can overlap the dimmed bottom bar (`:root:has(#app.selecting) dialog .toast`).
- Skip the save call or show a different toast when the layout editor has no changes (today it saves every time and says "저장되었습니다").

- HTTP (LAN) clipboard: the CSV/backup copy path copies after an `await`, so the fallback copy can miss the user-gesture window on iOS. Only affects non-HTTPS testing. Consider copying synchronously in the gesture.
- Soft-keyboard-aware toast (VisualViewport) once the keyboard overlap is confirmed on devices.
- Layout editor: long names overflow narrow bookcase cells (pre-existing).
- Arrange mode (`ARRANGE_ENABLED=false`) buttons were not visually verified in C2.
- Keyboard access to the book-info view (a title button, or a focusable row); today only the location button and the Places tab open it. Also mobile Tab order below 1024px, arrow-key navigation in the selection bottom bar, ⋮ menu vs back navigation, and DOM-level tests (happy-dom, dev dependency). Fits the 0.9.0 accessibility pass.
- Mobile (<640px) page-title row padding polish.
- Book-info/edit dialog: on browsers where tapping Cancel does not move focus (iPhone Safari), the required-title error can flash briefly before the dialog closes. Suppress the error when Cancel is pressed.
- Add the book cover to the book-info dialog once generated covers exist (0.8.1).
- Palette selection in settings (plum default, cappuccino, slate; further variants B "slate-night" and C "cocoa" from the design canvas); the palette maker in 0.9.0 is how new palettes get produced. Variants that change button shape (filled / tonal / ink) or pin icon shape (filled / outline) would need extra tokens such as `--accent-border`; build only when a variant is actually adopted.
- Paper-grain texture token (`--paper-grain`, `--paper-grain-opacity`), see docs/design.md 2.4. Static PNG tile, background only, evaluated in 0.8.1.
- Places tab ignores the format filter now (0.8.0 B1); the 0.8.3 redesign brings filters back. Consider a notice or chip when a `#tag` filter is active on the Places tab (decision 4 of 0.8.3).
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
- `#sample` 검색이 접두사로 매칭되어 `samples`, `sample-x` 같은 태그도 잡히는 문제 (샘플 삭제·검색 시 충돌 가능)
- 목록 개수 표기의 복수형 ("1 items")
- Places 탭 칩의 긴 이름 말줄임 처리
- KS X 1001 밖의 희귀 한글이 폴백 폰트로 표시됨 (Pretendard 서브셋 한계). 필요하면 서브셋 범위 확대 검토
- UI에 새 글자를 추가했을 때 서브셋에 없는 문자를 잡아내는 검사 (scripts/make-font-subset.sh의 누락 문자 보고를 테스트나 CI로 승격)
- Persist sort and format filter (today memory only; `mybooksort.viewMode` is the only saved view setting).
- The document/window listener-order check (24-listener baseline) has no script or written procedure; turn it into a script if it is needed again (`docs/maintainers.md` 5).
- `cellLabel` is built separately in `copyEditor.ts`, `placeList.ts`, `moveAll.ts` and `whereDialog.ts`; unify it and decide its home in the 0.8.3 Places work.
- Korean translation of `docs/maintainers.md`, made from the English file (the English file stays the source) once it is wanted.

## Rules for this file

- Claude Code may propose edits to "Ideas" in its reply, but never edits this file. Will edits it.