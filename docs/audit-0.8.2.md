# 0.8.2-C 감사 (읽기 전용)

- 기준 커밋: `12faf29a18795b5020dce18238ca04eb59df7a03` (`main`, 2026-12-06). 이 문서의 모든 `파일:줄` 참조는 이 커밋 기준이다.
- 작성: Claude Code, 브랜치 `claude/audit`. 이 문서 외에 저장소 파일은 바꾸지 않았다.
- 0.8.2-A(`claude/grid-perf`)는 기준 커밋에 이미 병합되어 있다(`bd81607` Merge PR #20, 변경은 `src/styles.css:246-249`의 `isolation` 2줄). 그래서 "미병합 변경"으로 따로 표시할 것이 없고, 감사 대상에 그대로 포함했다.
- 분석 스크립트는 저장소 밖(scratchpad)에서 Node 내장 모듈과 정규식으로만 돌렸다. `typescript` ^7은 JS 컴파일러 API가 없어 쓰지 않았다. 숫자는 모두 이 세션의 명령 출력에서 옮겼다.
- 확신도: **확실** = 정적 검색과 동적 사용 점검 모두 0건, **가능성 높음** = 0건이지만 검색 방식에 한계가 있음, **불확실** = 판단 근거 부족.

---

## 1. 파일 목록과 줄 수

요약: 추적 파일 221개. 손으로 쓰는 코드의 중심은 `src/`(하위 포함 10,982줄, 폰트 라이선스 텍스트 104줄 포함)이고 그중 `src/main.ts` 2,562줄이 가장 크다.
조사 방법: `git ls-files`의 각 파일을 읽어 줄 수(`\n` 기준, `wc -l`과 같음)와 바이트를 디렉터리별로 합산(`inventory.mjs`), NUL 바이트가 있으면 바이너리로 분류. `git status --short --ignored`, `git check-ignore`로 생성물 확인.

### 1.1 디렉터리별

| 디렉터리 | 파일 | 텍스트 | 바이너리 | 줄 수 | 바이트 |
|---|---:|---:|---:|---:|---:|
| `src` (바로 아래만) | 47 | 47 | 0 | 8,407 | 381,685 |
| `src/bookcase` | 5 | 5 | 0 | 736 | 32,086 |
| `src/floorplan` | 5 | 5 | 0 | 996 | 45,834 |
| `src/locales` | 2 | 2 | 0 | 656 | 44,442 |
| `src/palettes` | 1 | 1 | 0 | 76 | 2,744 |
| `src/fonts` | 2 | 1 | 1 | 104 | 322,164 |
| `src/sample` | 1 | 1 | 0 | 7 | 725 |
| `tests` | 28 | 28 | 0 | 2,606 | 118,335 |
| `tests/fixtures` | 11 | 11 | 0 | 340 | 9,659 |
| `scripts` | 10 | 10 | 0 | 440 | 21,157 |
| `scripts/android` | 3 | 3 | 0 | 138 | 5,912 |
| `src-tauri` (바로 아래) | 3 | 3 | 0 | 82 | 2,481 |
| `src-tauri/src` | 2 | 2 | 0 | 474 | 15,653 |
| `src-tauri/capabilities` | 2 | 2 | 0 | 37 | 761 |
| `src-tauri/icons` | 17 | 0 | 17 | 0 | 165,900 |
| `core` | 4 | 4 | 0 | 2,121 | 88,738 |
| `assets` (바로 아래) | 2 | 2 | 0 | 202 | 20,270 |
| `assets/icon` | 20 | 9 | 11 | 98 | 42,897 |
| `docs` | 15 | 15 | 0 | 916 | 96,134 |
| `legacy` | 2 | 2 | 0 | 141 | 4,812 |
| `.github` | 6 | 6 | 0 | 440 | 16,181 |
| `.claude` | 3 | 3 | 0 | 163 | 5,797 |
| `public` | 1 | 1 | 0 | 104 | 4,816 |
| `web-public` | 7 | 3 | 4 | 130 | 18,783 |
| `site` | 4 | 3 | 1 | 357 | 25,624 |
| `dev` | 2 | 2 | 0 | 26 | 897 |
| 루트 파일 | 16 | 16 | 0 | 8,263 | 257,995 |
| **합계** | **221** | | | | |

루트 16개 중 `Cargo.lock` 5,509줄, `package-lock.json` 1,788줄이 대부분이다.

### 1.2 큰 파일 상위 10개 (줄 수)

| 순위 | 파일 | 줄 | 바이트 | 구분 |
|---:|---|---:|---:|---|
| 1 | `Cargo.lock` | 5,509 | 132,930 | 생성물(잠금 파일) |
| 2 | `src/main.ts` | 2,562 | 109,962 | 소스 |
| 3 | `package-lock.json` | 1,788 | 58,395 | 생성물(잠금 파일) |
| 4 | `core/src/lib.rs` | 1,167 | 47,793 | 소스 |
| 5 | `src/styles.css` | 787 | 61,665 | 소스 |
| 6 | `core/src/locations.rs` | 493 | 21,737 | 소스 |
| 7 | `src/floorplan/editor.ts` | 490 | 22,358 | 소스 |
| 8 | `src/search.ts` | 482 | 17,977 | 소스 |
| 9 | `src-tauri/src/lib.rs` | 468 | 15,479 | 소스 |
| 10 | `core/src/backup.rs` | 445 | 18,809 | 소스 |

가장 큰 바이너리는 `src/fonts/PretendardSubset.woff2` 317,348바이트.

### 1.3 생성물·외부 데이터 구분

| 분류 | 경로 | 만드는 것 | 커밋 여부 |
|---|---|---|---|
| 생성물(커밋됨) | `Cargo.lock`, `package-lock.json` | cargo / npm | 커밋, Will만 수정 |
| 생성물(커밋됨) | `src-tauri/icons/*` (17) | `npm run icons` (`tauri icon assets/icon/icon.png`) | 커밋 |
| 생성물(커밋됨) | `assets/icon/android/**` | `scripts/make-android-icons.sh` (rsvg-convert) | 커밋 |
| 생성물(커밋됨) | `web-public/icons/*` | `scripts/make-pwa-icons.sh` (rsvg-convert) | 커밋 |
| 생성물(커밋됨) | `src/fonts/PretendardSubset.woff2` | `scripts/make-font-subset.sh` (fontTools) | 커밋 |
| 외부 데이터 | `src/fonts/LICENSE-Pretendard.txt`, `public/fonts/…`, `web-public/fonts/…` | 같은 스크립트가 원본 LICENSE를 3곳에 복사 | 커밋 |
| 외부 데이터 | `assets/cover-icons.svg`, `assets/cover-icons.json` | 전달받은 원본(design.md 5절: 다시 그리지 않음) | 커밋 |
| 외부 원본 | `assets/fonts-src/` | Pretendard 원본 | 무시됨(`.gitignore:22`) |
| 빌드 산출물 | `dist/`, `dist-web/`, `target/`, `src-tauri/gen/`, `dist-android/` | 빌드 | 무시됨 |
| 개발 전용 | `dev/*.html`, `src/bookcase/harness.ts`, `src/floorplan/harness.ts` | `npm run dev`에서만 열림 | 커밋, 빌드에 안 들어감 |
| 별도 사이트 | `site/` (`index.html`, `app.js`, `icon.png`, `vercel.json`) | 설치 안내 페이지(docs/wkim-dev-download.md) | 커밋 |

---

## 2. `src/main.ts` 구역 지도

요약: 2,562줄이 23개 구역으로 나뉜다. 모든 구역이 모듈 수준 `state` 객체와 `api`, 그리고 `$`/`h`/`t`/`toast`/`fail`/`reload`/`render`를 공유한다. 의존이 가장 적은 것은 DOM 도우미·토스트·업데이트 배너, 가장 많은 것은 위치 보기와 `wire()`다.
조사 방법: 파일 전체를 직접 읽음. 보조로 `grep -n "^let \|^const \|^function \|^async function "`와 `$("…")`/`getElementById` 호출 위치를 확인.

### 2.1 구역 표

| 줄 | 구역 | 하는 일 | 읽는 상태 | 쓰는 상태 | 부르는 외부 모듈 | E 분리 후보 |
|---|---|---|---|---|---|---|
| 1-60 | imports | 41개 모듈 import, `styles.css`, `appearance`(부수효과) | | | 전부 | (main에 남음) |
| 62-89 | 전역 상태 | `PAGE_SIZE`, `state`(15개 필드), `api` | | | `viewMode`(초기값) | 공유 상태 모듈 |
| 91-137 | DOM 도우미 | `$`, `h`, `mergeRanges`, `setHighlighted`, `collator` | DOM | | | 공통(dom) |
| 139-182 | 데이터 로드 | `reload`(목록·휴지통·배치·사본·사서 모드 로드 후 `render`), `sweepLocTags` | `state.books/allCopies/layout`, `locReport`, `sweepingLoc` | `state.books/trashed/layout/copies/allCopies/copiesByBook/librarian`, `#s-librarian` | `places`, `locTag`, `api` | 공통(data) |
| 184-218 | 웹 보호 장치 | 백업 알림 배너, 설치 안내, 영구 저장 요청 | `state.settings/books/trashed`, `storagePersisted` | `#banner-backup*`, `#s-backup-status`, `#s-persist`, `#banner-install`, sessionStorage | `backup`, `pwa` | backup |
| 220-226 | 오류 | `errorText`, `fail` | | 토스트 | | 공통 |
| 228-383 | 렌더 본체 | `currentList`, `placeTexts`, `computeHits`(검색·정렬), 고정 섹션, `tileGrid`, `render()`(탭·필터·페이지·빈 상태) | `state.*` 거의 전부, `caseBox`, `rowMenus` | `state.selecting/selected`(정리), `#page-title` 등 20여 id, localStorage `mybooksort.pinsOpen` | `search`, `emptyState`, `places`, `pin`, `icons` | list/grid render |
| 385-783 | 위치 보기 | 위치 탭 렌더(평면도·층·책장·칸), "N개 더" 잘라내기, 책장 창(`#casebox-dialog`), 칸 메뉴(열기/정렬/모두 옮기기), 정리 모드(꺼짐), `handlePvAction` | `state.layout/allCopies/books/query/format`, `pvArrange`, `pvToggled`, `lastHits`, `caseBoxUid`, `pvPlanFloor`, `cbExpanded`, `cbMenu`, `cbSorts` | 위 모듈 변수 전부, `caseBox` | `places`, `planOverview`, `cellSort`, `moveAll`, `placeList`(콜백) | places view |
| 387-396 | (위치 보기 안에 끼어 있음) 사본 편집기 생성 | `createCopyEditor($("f-copies"))` | `state.layout` | | `copyEditor` | dialogs(책 대화상자) |
| 785-833 | 태그 막대·활성 태그 칩 | 좌측 태그 목록, 검색어의 `#태그` 칩 | `state.query/view`, `lastTagbarKey` | `#tagbar`, `#active-tags` | `pin` | search wiring |
| 835-1000 | 행과 카드 | `renderCard`(목록 행), `snippetLine`, `formatMark`, `rowMenuEnd`(⋮), `renderCover`, `coverIconSvg`, `installCoverSprite`, `renderTile`(그리드 카드), `placeLine` | `state.selecting/selected/layout/copiesByBook/allCopies/query` | 새 요소만 만듦 | `rowView`, `cover`, `coverIcon`, `search`, `places`, `icons` | rows and menus / list/grid render |
| 1002-1037 | ⋮ 메뉴 | `rowMenus`(한 번에 하나), 메뉴 위치 계산, 포커스 복귀 | `rowMenuViews` | 메뉴 `hidden`/위치 | `rowMenu` | rows and menus |
| 1039-1162 | 선택 모드 | 선택 바, 전체 선택, 일괄 삭제·복원·내보내기 | `state.selecting/selected/view/settings` | `state.selecting/selected`, `#selbar`, `#sel-*` | `api` | (rows and menus 또는 별도 selection) |
| 1164-1214 | 검색 안내문·언어 재구성 | `fitSearchPlaceholder`(canvas 측정), `rebuildLocalizedUi` | `state.sort`, `phCanvas` | `#search` placeholder, `#sort` | `i18n` | search wiring |
| 1216-1281 | 토스트·확인 | `placeToast`(모달 안으로 이동), `toast`, `confirmDialog`, 문서 수준 `close` 리스너(1238, 모듈 로드 시 등록) | `toastHome/Timer/Fill` | `#toast`, `#confirm-*` | `toastHost` | dialogs(공통) |
| 1283-1371 | 가져오기·복원 흐름 | CSV 가져오기 모드 선택, 샘플 가져오기, 전체 백업 병합/교체 | `state.books` | `locReport`, `#import-*`, `#backup-*` | `api`, `locTag` | backup |
| 1373-1682 | 추가/수정·책 정보 대화상자 | 태그 입력기, 중복 경고, 제목 오류, 위치 선택기, 마지막 위치 기억, 읽기 보기, 저장 | `state.books/layout/copies/copiesByBook/librarian`, `editing`, `duplicateAcknowledged`, `viewing` | 같은 변수들, `#book-dialog`/`#f-*`/`#bv-*`, localStorage `mybooksort.lastPlace` | `bookView`, `copyMenu`, `places`, `lastFloor`, `copyEditor` | dialogs |
| 1684-1734 | 카드 동작 | `onCardAction`(edit/view/where/pin/trash/restore/purge), `emptyTrash` | `state.books/trashed` | api 호출 후 `reload` | `pin` | rows and menus |
| 1736-1918 | 설정·내보내기 | 설정 메시지, `renderSettings`, 폴더 이동, Android 파일 브리지, `exportCsvMobile`(공유/저장/복사, CSV·JSON), `noteBackup`, 폴더 열기, 경고 배너 | `state.settings`, `settingsMsgTimer` | `state.settings`, `#s-*`, `#banner-warning*` | `appearance`, `palettes`, `i18n`, `copyMenu`, `backup`, `@tauri-apps/plugin-opener`(동적) | settings + backup |
| 1920-2025 | 업데이트 | 데스크톱 업데이트 배너·설치, Android 릴리스 배너, PWA 새로고침 배너, 수동 확인 | `state.settings`, `pendingUpdate`, `pendingRelease` | 같은 변수, `#banner-update*` | `updater`, `releaseCheck`, `@tauri-apps/plugin-opener`(동적) | settings |
| 2027-2066 | 서랍·태그 토글 | `setDrawer`(inert, role=dialog), `toggleTagInQuery` | `drawerOpen`, `state.query` | `drawerOpen`, `state.query/limit`, `#sidepanel`, `#drawer-scrim` | | search wiring |
| 2068-2488 | `wire()` | 모든 이벤트 연결(아래 2.2) | 거의 전부 | 거의 전부 | `layoutDialog`, `placeList`, `moveAll`, `whereDialog`, `pvDrag`, `tutorialDialog`, `copyMenu`, `lastFloor`, `llmPrompt`, `locTag` | 각 기능 모듈로 흩어짐 |
| 2490-2523 | Android 뒤로가기 | 열린 dialog 스택(MutationObserver), `installNativeBack`/`installHistoryBack` | `drawerOpen`, `state.selecting/view` | `state.view/limit` | `backNav` | (main 또는 shell) |
| 2525-2562 | `main()` | 스프라이트 삽입, select 강화, api 대기, 번역, 연결, 설정 로드, SW 등록, 튜토리얼, 업데이트 확인 | `state.settings` | `state.settings`, `<html data-platform/data-web>` | `pwa`, `updater`, `releaseCheck`, `tutorial` | (main에 남음) |

### 2.2 `wire()` 안의 묶음 (줄 범위)

| 줄 | 묶음 | 대응 후보 |
|---|---|---|
| 2069-2085 | 검색창, 지우기 | search wiring |
| 2087-2113 | 탭, 형식 필터, 보기 전환, 정렬 | list/grid render |
| 2115-2124 | 태그 막대, 활성 태그 칩 클릭 | search wiring |
| 2125-2162 | 서랍, 전역 Esc(캡처 단계 2개), ⋮ 메뉴 바깥 탭·스크롤·리사이즈 닫기 | rows and menus / shell |
| 2163-2204 | `#list` 클릭·키 위임(선택, ⋮, data-act, 카드 탭 → 책 정보, 평면도 키보드) | rows and menus + places view |
| 2205-2222 | 위치 칸 리사이즈 재계산, 더 보기, 휴지통 비우기, 선택 버튼 | list/grid render, selection |
| 2224-2244 | 추가 버튼, 빈 상태 버튼, 책 폼 제출·취소, 중복·제목 오류 | dialogs |
| 2246-2258 | 도움말, 튜토리얼 | dialogs |
| 2260-2378 | 설정 열기/닫기, 언어·모드·팔레트·글자 크기, 폴더, CSV 내보내기/가져오기, AI 프롬프트 복사, 전체 백업 내보내기/가져오기 | settings + backup |
| 2379-2391 | 책 정보 복사 메뉴 | dialogs |
| 2392-2430 | 위치 표시(`setupWhere`), 끌어놓기(`setupDrag`), 목록 창, 모두 옮기기, 위치 선택기 변경, 배치 편집기 | places view + dialogs |
| 2431-2468 | 사서 모드, 업데이트 확인, 배너 버튼들, 알림 설정 | settings |
| 2470-2487 | 단축키(⌘N, ⌘F, Esc) | search wiring / shell |

### 2.3 여러 구역이 함께 읽고 쓰는 공유 상태

| 상태 | 쓰는 곳 | 읽는 곳 |
|---|---|---|
| `state.books` | 데이터 로드(144) | 렌더, 위치 보기(407, 531), 태그 막대(렌더 경유), 책 대화상자(1624, 1668), 카드 동작(1689), 가져오기(1318), 목록 창 콜백(2408), `main`(2547) |
| `state.trashed` | 데이터 로드 | 렌더, 백업 배너(190), 카드 동작, 휴지통 비우기, `main` |
| `state.view` | 탭(2090), 뒤로가기(2513) | 렌더, `computeHits`, 태그 막대, 활성 칩, 선택 모드, `#list` 클릭, 리사이즈(2209), 끌어놓기(2399), 뒤로가기 |
| `state.query` | 검색(2071), 지우기(2080), Esc(2484), `toggleTagInQuery`(2062) | `computeHits`, 렌더, 태그 막대, 활성 칩, 위치 보기, `scopeNote`, `placeLine` |
| `state.format` | 형식 필터(2098) | `computeHits`, 렌더, `scopeNote`, `handlePvAction`(666) |
| `state.sort` | 정렬(2111) | `computeHits`, `rebuildLocalizedUi` |
| `state.limit` | 검색·탭·형식·태그·더 보기·뒤로가기 | 렌더 |
| `state.viewMode` | 보기 전환(2106) | 렌더 |
| `state.settings` | `main`(2537), `openSettings`(1802), `applyRelocation`(1794) | 웹 보호 장치, 선택 내보내기, `exportCsvMobile`, `noteBackup`, 설정, 폴더 열기, 경고 배너, 업데이트, `wire` 설정 버튼들, `main` |
| `state.selecting`, `state.selected` | 선택 모드, 렌더(298-305 정리), 탭(2091), 뒤로가기 | 렌더, `renderCard`, `renderTile`, `#list` 클릭, 단축키, 뒤로가기 |
| `state.layout` | 데이터 로드 | 위치 보기, 행(`placeText`), 책 대화상자 위치 선택기, 사본 편집기, `setupWhere`, 목록 창, 모두 옮기기, AI 프롬프트, 빈 상태 판정 |
| `state.allCopies` | 데이터 로드 | `placeTexts`, `sweepLocTags`, 위치 보기, `placeLine`, `setupWhere`, 목록 창 |
| `state.copies`, `state.copiesByBook` | 데이터 로드 | 책 대화상자(`fillPlace`), `renderCard` |
| `state.librarian` | 데이터 로드, 사서 모드 체크박스(2436) | 책 대화상자(`fillPlace`) |
| `api` | `main`(2528) | 거의 모든 구역 |
| `locReport` | 가져오기(1312, 1316) | 데이터 로드(`sweepLocTags`) |
| `caseBox`, `lastHits` | 위치 보기 | 렌더(344) |
| `rowMenus` | ⋮ 메뉴 | 렌더(296), `wire` 전역 리스너 |
| `drawerOpen` | 서랍 | `wire` Esc, 뒤로가기 |
| `viewing` | 책 대화상자 | 복사 메뉴(`active`, 2382), 제목 blur(2240) |
| `duplicateAcknowledged` | 책 대화상자 | `wire`(2233) |
| `openPlaceList`, `openMoveAll`, `openLayoutFn`, `openTutorial`, `renderWhere` | `wire`(나중에 대입) | 위치 보기, 책 대화상자, `main` |
| `storagePersisted` | 웹 보호 장치 | 설정(`renderWebStatus`) |
| 함수 `toast`, `fail`, `confirmDialog`, `reload`, `render`, `setSettingsMessage`, `exportCsvMobile`, `cellLabel` | | 3개 이상 구역에서 호출 |

### 2.4 분리 순서 제안 (의존이 적은 것부터)

1. **DOM 도우미**(91-137): 상태 없음. 다른 모든 분리의 전제.
2. **토스트·확인**(1216-1281): `$`, `h`, `toastHost`만 필요. 모듈 로드 시 등록되는 `close` 리스너(1238)를 함께 옮겨야 한다.
3. **업데이트 배너**(1920-2025): `state.settings`와 `setSettingsMessage`를 인자로 받으면 독립.
4. **검색 안내문**(1164-1200): `$`, `t`만 필요. `rebuildLocalizedUi`는 `render`를 부르므로 main에 남긴다.
5. **행·카드·표지·⋮ 메뉴**(835-1037): 읽기만 하는 상태(`selecting/selected/layout/copiesByBook/allCopies/query`)를 컨텍스트로 넘기면 됨. 쓰기 없음.
6. **선택 모드**(1039-1162): `state.selecting/selected` 쓰기, `render`/`reload`/`toast`/`exportCsvMobile` 호출. 5 이후.
7. **설정·백업·내보내기**(1283-1371, 1736-1918, `wire` 2260-2378): `state.settings` 쓰기, `reload`. 한 모듈 또는 settings/backup 둘.
8. **책 대화상자**(1373-1682, 387-396의 사본 편집기 포함): `editing/viewing/duplicateAcknowledged`를 모듈 안으로. `onCardAction`이 이를 부른다.
9. **위치 보기**(385-783): 모듈 변수 12개와 `render`·`reload` 상호 호출이 가장 많다. 0.8.3에서 재설계될 구역이므로, 분리는 하되 동작 변경 없이 통째로 옮기는 것이 위험이 가장 작다.
10. `render()`·`wire()`·`main()`·뒤로가기는 조립 역할로 `main.ts`에 남긴다.

주의: 387-396의 `copyEditor`는 위치 보기 구역 안에 있지만 책 대화상자 소속이다. 584의 `openTutorial`도 위치 보기 구역에 선언되어 있지만 도움말 소속이다.

---

## 3. 쓰이지 않는 것

요약: 완전히 쓰이지 않는 export는 없다. 미사용으로 판단한 것은 CSS 6규칙(`.pin-btn` 4개, `#where-dialog`, `.wh-sec`)과 로케일 키 10개(ko/en 각각). 그 밖에 꺼진 기능(정리 모드)의 코드가 있다.
조사 방법: `analyze.mjs`(export 수집 후 단어 경계 검색 + named import 절 대조, CSS 규칙 단위 파싱 후 클래스·id 토큰 검색, 로케일 키 따옴표 리터럴 검색), `git grep -nF/-nE`로 재확인. 동적 사용 점검은 아래 3.0의 패턴으로 했다.

### 3.0 동적 사용 점검 방법

| 대상 | 점검 패턴 | 발견된 동적 생성 |
|---|---|---|
| 문자열 조합 클래스명 | `` ([\w-]+-)\$\{ `` (템플릿 접두사) | `tone-${…}`(main.ts:931), `row-title-`, `row-menu-`, `row-more-`, `row-more-label-`, `tile-view-`(id), `c-`(api.ts:156, uid) |
| 문자열 조합 로케일 키 | `` `prefix.${ ``, `"prefix." +` | `format.`(bookView.ts:25, main.ts:691/904, placeList.ts:216), `tab.`(main.ts:309), `sort.`(main.ts:570), `form.`(main.ts:889), `settings.mode.`(main.ts:1776), `settings.textSize.`(main.ts:1780), `tutorial.`(tutorialDialog.ts:25-26) |
| data-act 값 | `data-act: "…"`, `dataset.act = "…"`, `act === "…"`, 헬퍼 인자(`mk("up", …)`, `item("pin", …)`) | 정의와 처리가 짝이 맞지 않는 값 0개 |
| HTML 문자열 안의 사용 | `innerHTML` 템플릿 7곳 검색(4.2절 보안 참고) | 템플릿 안의 클래스·id도 검색 대상에 포함 |
| HTML 속성 번역 | `data-i18n`, `data-i18n-placeholder/-title/-aria` (index.html 144곳) | 따옴표 리터럴 검색에 포함됨 |
| Rust·스크립트·CI | `git grep` 저장소 전체(`docs`, `src/locales` 제외) | 해당 없음 |

### 3.1 export

| 분류 | 개수 | 내용 |
|---|---:|---|
| 다른 src 파일이 import | 209 | 정상 |
| 테스트에서만 import | 38 | 예: `search.ts:63 normalize`, `library.ts:72 csvSafe`, `backNav.ts:25 decideBack`, `palettes.ts:19 PALETTE_VARS`, `bookcase/model.ts:35 locateCell`, `bookcase/model.ts:43 cellIds`, `floorplan/geometry.ts:11 footprint`, `floorplan/geometry.ts:23 moveTo` 등. 순수 함수를 테스트하려고 연 export이므로 **유지** |
| 자기 파일 안에서만 쓰임 | 66 | 대부분 `interface`/`type`(예: `rowView.ts:9 RowTags`, `search.ts:213 ParsedQuery`)과 일부 함수(`appearance.ts:54 applyAppearance`, `i18n.ts:37 resolveLanguage`, `library.ts:60 dedupeKey`, `select.ts:12 enhanceSelect`, `copyMenu.ts:49 execCopy`, `pin.ts:9 isStatusTag`). `export` 키워드만 불필요할 뿐 코드는 쓰임 |
| 아무 데서도 안 쓰임 | **0** | |

판단 근거: 1차로 단어 경계 검색(313개 export), 2차로 `import { … } from "./x"` 절을 해석해 실제로 그 파일에서 가져오는지 대조. 1차에서 "사용"이었지만 2차에서 같은 이름의 다른 심볼이었던 7개(`bookcase/editor.ts:24`·`floorplan/editor.ts:23 EditorOptions`, `places.ts:9 Bookcase`, `types.ts:3 Format`, `cellIds`, `footprint`, `moveTo`)를 재분류했다. `npx tsc --noEmit --noUnusedLocals --noUnusedParameters`는 오류 0(tsconfig에 이미 두 옵션이 켜져 있음, `tsconfig.json:8-9`).

### 3.2 CSS 선택자 (`src/styles.css` 512규칙, `src/palettes/plum.css` 2규칙)

| 위치 | 규칙 | 검색 결과 | 동적 점검 | 확신도 |
|---|---|---|---|---|
| `src/styles.css:135` | `.pin-btn { opacity: 0.55; }` | `pin-btn`: src·index.html·scripts·tests 0건 (docs 2건) | `pin-${` 0건, `className`/`classList` 대입 0건 | 확실 |
| `src/styles.css:136` | `.pin-btn.pinned { … }` | 같음 | 같음 | 확실 |
| `src/styles.css:722` | `.pin-btn .ico { … }` | 같음 | 같음 | 확실 |
| `src/styles.css:723` | `.pin-btn.pinned { color: var(--text); }` | 같음 | 같음 | 확실 |
| `src/styles.css:664` | `#where-dialog { … }` | `where-dialog`: 저장소 전체에서 이 줄 1건 | `id = "…"` 대입, innerHTML 템플릿 0건. 위치 창은 v0.6.0(`4a291e3`)에서 책 정보의 `#f-where`로 바뀜 | 확실 |
| `src/styles.css:665` | `.wh-sec { … }` | `wh-sec`: 이 줄 1건 | `wh-${` 0건(`whereDialog.ts`는 `wh-plan`, `wh-cell` 등 리터럴만 씀) | 확실 |

- ROADMAP E는 `.pin-btn`을 "3 rules"라고 적었지만 실제로는 4규칙이다(10절 D4).
- `.cover.tone-*` 6규칙(`styles.css:329-334`)은 리터럴 검색 0건이지만 `tone-${tone}`(main.ts:931)와 `COVER_TONES`(cover.ts:4)로 쓰인다. **사용 중**.
- `plum.css`의 변수 38개는 모두 `var(--…)`로 참조된다. 미사용 0.
- 한계: 클래스 이름이 흔한 단어(`count`, `hint`, `small` 등)이면 다른 문자열에 걸려 "사용"으로 나올 수 있다. 그래서 이 표는 "확실히 안 쓰이는 것"의 목록이고, 숨은 미사용이 더 있을 수 있다.

### 3.3 로케일 키 (en 324개, ko 324개, 양쪽 차이 0)

| 키 | 위치(en/ko 같은 줄) | 리터럴 검색 | 동적 접두사 | 확신도 |
|---|---|---|---|---|
| `search.matchedIn` | `:41` | 0건 | `search.` 조합 없음 | 확실 |
| `field.title` | `:43` | 0건 | `field.` 조합 없음 | 확실 |
| `field.author` | `:44` | 0건 | 같음 | 확실 |
| `field.publisher` | `:45` | 0건 | 같음 | 확실 |
| `field.tags` | `:46` | 0건 | 같음 | 확실 |
| `field.description` | `:47` | 0건 | 같음 (스니펫 라벨은 `form.${field}`를 씀, main.ts:889) | 확실 |
| `select.none` | `:85` | 0건 | `select.` 조합 없음 | 확실 |
| `toast.exportedN` | `:97` | 0건 | `toast.` 조합 없음(선택 내보내기는 `toast.exportedTo`, main.ts:1156) | 확실 |
| `where.none` | `:253` | 0건 | `where.` 조합 없음 | 확실 |
| `where.title` | `:305` | 0건 | 같음 (위치 창 제목이던 키로 보임) | 확실 |

- 리터럴 0건이지만 동적 접두사로 쓰이는 키 15개(`settings.mode.*` 3, `settings.textSize.*` 3, `sort.added`, `tutorial.1-4.title/body` 8)는 **사용 중**.
- 검색 범위: `src/**/*.ts`(locales 제외), `index.html`, `dev/*.html`, `vite.config.ts`, `scripts/pwa-plugin.ts`, 그리고 `git grep`으로 저장소 전체(docs·locales 제외). 테스트에서 이 키들을 참조하는 곳도 0건.

### 3.4 꺼진 기능: 위치 보기 정리 모드(끌어놓기)

`main.ts:398 const ARRANGE_ENABLED = false; // … the code stays`. 버튼이 그려지지 않으므로(742) `pvArrange`는 항상 `false`이고 아래 코드는 실행되지 않는다. 주석이 "코드는 남긴다"고 명시하므로 미사용이 아니라 **의도적으로 보존된 코드**로 분류한다.

| 위치 | 내용 |
|---|---|
| `src/pvDrag.ts` (144줄) | 끌어놓기 구현 전체 |
| `src/main.ts:398-418, 425, 429, 464, 625-628, 718-721, 731, 736-737, 742, 773, 2397-2404` | `pvArrange` 분기, `moveCopy`, `setupDrag` 연결 |
| `src/locales/*.json:297-300` | `pv.arrange`, `pv.arrangeHint`, `pv.moved`, `pv.cleared` |
| `src/styles.css:653-657` | `.pv-arrange …`, `.drop-hot`, `.pv-dragging`, `.pv-ghost` |

0.8.3 위치 탭 재설계에서 다시 쓸지 Will 결정 필요(11절).

### 3.5 assets

| 파일 | 참조 | 판단 |
|---|---|---|
| `assets/cover-icons.svg` | `src/main.ts:9`(`?raw`), `scripts/check-web-build.mjs:40`, `tests/coverIcon.test.ts` | 사용 |
| `assets/cover-icons.json` | `tests/coverIcon.test.ts:8`만 (앱은 `src/coverGenres.json`을 씀) | 사용(테스트의 아이콘 목록 기준). 유지 |
| `assets/icon/icon.png` | `package.json:15`, `scripts/android-build.sh:27` | 사용 |
| `assets/icon/icon.svg`, `icon-light.svg`, `icon-mark.svg` | `README.md:175`가 원본으로 설명 | 원본 보존용. 유지 |
| `assets/icon/pwa-icon.svg`, `pwa-maskable.svg` | `scripts/make-pwa-icons.sh` | 사용 |
| `assets/icon/android-*.svg`, `assets/icon/android/**` | `scripts/make-android-icons.sh`, `scripts/android-build.sh` | 사용 |

미사용 asset: 없음.

### 3.6 scripts

| 스크립트 | 참조하는 곳 | 판단 |
|---|---|---|
| `android-build.sh` | `ci.yml:86`, `release.yml:165`, README | 사용 |
| `bump-version.mjs` | `package.json` `bump` | 사용(Will 전용) |
| `check-version.mjs` | `package.json`, `ci.yml:21`, `release.yml:69,157` | 사용 |
| `check-web-build.mjs` | `ci.yml:26`, `web-release.yml:38` | 사용 |
| `make-checksums.sh` | `release.yml:218,226` | 사용 |
| `pack-signatures.sh` | `release.yml:202`, `pack-signatures.yml:25` | 사용 |
| `pwa-plugin.ts` | `vite.config.ts:3` | 사용 |
| `make-font-subset.sh` | `NOTICE`, `src/styles.css`(주석), release notes | 수동 실행 도구. 유지 |
| `make-android-icons.sh` | 참조 0건 (파일 머리 주석만) | 수동 실행 도구. 유지 |
| `make-pwa-icons.sh` | 참조 0건 (파일 머리 주석만) | 수동 실행 도구. 유지 |
| `android/MainActivity.kt`, `file_paths.xml`, `provider.xml` | `android-build.sh` | 사용 |

### 3.7 `package.json` scripts

| 이름 | 참조 | 판단 |
|---|---|---|
| `dev`, `build`, `build:web`, `test`, `typecheck`, `check-version`, `tauri`, `icons`, `bump` | README, CI, CLAUDE.md, `.claude/settings.json` 중 하나 이상 | 사용 |
| `preview`, `preview:web` | 저장소 어디에도 언급 없음 | 개발 편의(빌드 결과 미리보기). 유지 권장, Will 확인 |

### 3.8 테스트 헬퍼와 fixture

- 테스트 파일 안의 최상위 `const`/`function` 헬퍼 중 한 번만 나오는(정의만 있는) 것: 0개.
- `tests/fixtures` 11개 모두 쓰인다. `import-korean-headers.csv/.expected.json`은 파일 이름 검색으로는 0건이지만 `tests/library.test.ts:60`과 `core/src/lib.rs:1053`이 `["import-basic", "import-korean-headers"]`로 이름을 조합한다(동적 사용 점검의 예).

### 3.9 Cargo 의존성

모두 사용 중(7.2절). 미사용 0.

### 3.10 `legacy/palettes`

`cappuccino.css`, `slate.css`: **Will 결정 대기** (ROADMAP E와 design.md 2.3에 보존 방침이 있음).

### 3.11 참고: 코드에서 참조하지 않는 HTML id

`index.html:31 id="tab-places"`, `index.html:174 id="f-tags-input"`은 TS·CSS에서 id로 찾지 않는다(각각 `.tab`, `#f-tags input`으로 접근). 삭제 대상은 아니며 정보로만 적는다. `index.html:14 logo-tabs`는 `mask="url(#logo-tabs)"`로 쓰인다.

---

## 4. 중복 로직

요약: 같은 일을 하는 코드가 7묶음 있다. 합쳐도 줄어드는 양은 합계 약 50줄(4절 표 #1~#7의 추정치 합)로 작고, 대부분 E의 `main.ts` 분리와 함께 처리하는 것이 자연스럽다. 새 프레임워크·상태 라이브러리·컴포넌트 계층은 제안하지 않는다.
조사 방법: `main.ts` 정독 중 발견 + `git grep`(`replace(/\{(\w+)\}/g`, `createElementNS`, `new Intl.Collator`, `addEventListener("close"`, `t("toast.error"`, `function fill(Options|Select)`, `dupKey|dedupeKey`).

| # | 내용 | 위치 | 합치면 줄어드는 양 | 위험 |
|---|---|---|---|---|
| 1 | 중복 판정 키: `main.ts`의 `dupKey`는 `library.ts`의 `dedupeKey`와 글자까지 같다 | `src/main.ts:1459-1461`, `src/library.ts:60` | 3줄 | 낮음. 다만 10절 B1(저자 `N/A`) 판단과 묶어 결정 |
| 2 | SVG 요소 생성 도우미가 두 벌 | `src/whereDialog.ts:16-23`(`svgEl`), `src/planOverview.ts:66-72`(`el`) | 약 7줄 | 낮음 |
| 3 | 문자열 치환 `{name}` 함수가 세 벌 | `src/i18n.ts:64`(`t`), `src/bookcase/editor.ts:54`, `src/floorplan/editor.ts:115`(`fmt`) | 약 2줄 | 낮음. 편집기들은 dev harness에서도 쓰여 i18n에 의존하지 않으려는 의도일 수 있음 |
| 4 | select 옵션 채우기가 세 벌 | `src/main.ts:1488`(`fillOptions`), `src/main.ts:1761`(`fillSelect`), `src/copyEditor.ts:43`(`fillSelect`) | 약 8줄 | 낮음 |
| 5 | 설정 오류 표시 `setSettingsError(t("toast.error", { error: errorText(err) }))`가 반복 | `src/main.ts` 2279, 2285, 2290, 2306, 2312, 2322, 2332, 2440 (그리고 2347에 이미 `showErr`가 있음) | 약 8줄(호출이 짧아짐) | 낮음 |
| 6 | 마지막 위치 저장(`localStorage.setItem(LAST_PLACE_KEY…)` + try/catch) 두 번, 공유 시트 문구 두 번 | `src/main.ts:1532-1538` / `1549-1555`, `src/main.ts:1859` / `1872` | 약 10줄 | 낮음 |
| 7 | 책장 안 책 수 합계 `g.tiers.reduce(…)` 두 번, 목록 행과 그리드 카드의 저자·선택 체크박스 조립 두 번 | `src/main.ts:594` / `733`, `src/main.ts:849,874-879` / `968,977-982` | 약 12줄 | 중간: 렌더 경로라 특성화 테스트(D) 뒤에 할 것 |
| 참고 | 평면도 그리기: `whereDialog.ts`(30-39, 72-84)와 `planOverview.ts`가 비슷한 격자·책장 사각형을 각각 그림 | `src/whereDialog.ts`, `src/planOverview.ts`, `src/where.ts` | 측정 안 함 | 높음: 0.8.3 위치 탭 재설계 범위. 지금 합치지 않는 것을 권장 |
| 참고 | `localStorage` 접근 + try/catch가 12개 파일에 흩어져 있음 | `api.ts`, `appearance.ts`, `backup.ts`, `cellSort.ts`, `i18n.ts`, `lastFloor.ts`, `main.ts`(5곳), `releaseCheck.ts`, `tutorial.ts`, `viewMode.ts`, harness 2개 | 측정 안 함 | 저장 키는 바꾸지 않는다는 E 규칙이 있어, 합치더라도 키 문자열은 그대로 둬야 함 |

의도된 중복(합치지 않음): Rust `core/src/lib.rs`의 `plan_import`와 TS `src/library.ts`의 `planImport`(CLAUDE.md 5절, 공유 fixture로 검사). 대화상자 Promise 패턴(`confirmDialog` 1272, `chooseImportMode` 1284, `chooseBackupMode` 1342)은 반환 규칙이 서로 달라 합칠 이득이 작다.

"제안" 절: 해당 없음. 위 항목은 모두 기존 함수 하나로 모으는 수준이라 새 추상화가 아니다.

---

## 5. import 순환

요약: 실행 시 순환 없음(확인한 파일 83개, import 간선 236개). 타입 전용 import까지 넣으면 `src/api.ts` ↔ `src/webdb.ts` 1건이 있으나 빌드 때 지워진다.
조사 방법: `analyze.mjs`가 `src/**/*.ts`(53), `tests/*.ts`(28), `vite.config.ts`, `scripts/pwa-plugin.ts`의 정적 `import … from`, `export … from`, 동적 `import("…")`, `import.meta.glob`를 해석해 그래프를 만들고 Tarjan SCC로 순환을 찾음. 해석 실패한 상대 경로 0건.

| 항목 | 결과 |
|---|---|
| 순환(값 import만) | 없음 |
| 순환(타입 import 포함) | `src/webdb.ts:9 import type { Api } from "./api"` ↔ `src/api.ts:6 import { createWebApi } from "./webdb"` |
| 자기 참조 | 없음 |
| 동적 import | 5건, 모두 패키지: `src/api.ts:62`(`@tauri-apps/api/core`), `src/main.ts:1906,1946`(`@tauri-apps/plugin-opener`), `src/updater.ts:12`(`plugin-updater`), `src/updater.ts:27`(`plugin-process`) |
| `import.meta.glob` | `src/i18n.ts:7` (`./locales/*.json`) |
| 아무 src도 import하지 않는 src 파일 | `src/main.ts`(진입점, `index.html:376`), `src/bookcase/harness.ts`, `src/floorplan/harness.ts`(`dev/*.html`) |

허브 파일:

| 많이 import되는 파일 | 전체 | src에서 | tests에서 |
|---|---:|---:|---:|
| `src/types.ts` | 22 | 17 | 5 |
| `src/floorplan/types.ts` | 11 | 8 | 3 |
| `src/bookcase/model.ts` | 10 | 7 | 3 |
| `src/floorplan/geometry.ts` | 8 | 7 | 1 |
| `src/places.ts` | 8 | 7 | 1 |
| `src/bookcase/types.ts` | 7 | 6 | 1 |
| `src/icons.ts` | 6 | 6 | 0 |
| `src/lastFloor.ts` | 6 | 5 | 1 |

| 많이 import하는 파일 | 서로 다른 대상 수 |
|---|---:|
| `src/main.ts` | 42 |
| `src/layoutDialog.ts` | 12 |
| `src/api.ts` | 6 |
| `src/bookcase/harness.ts`, `src/floorplan/harness.ts` | 6 |

`main.ts`가 유일한 집중점이다. 분리 후에도 순환이 생기지 않으려면 새 기능 모듈이 `main.ts`를 import하지 않고, `render`/`reload`/`toast`는 인자(콜백)로 받는 현재 방식(`setupPlaceList`, `setupMoveAll`, `setupLayoutDialog`의 deps 객체)을 따르면 된다.

---

## 6. 테스트 지도

요약: `npm test` 28파일 323개 통과(1.55초), `cargo test -p mybooksort-core` 43개 통과. 순수 로직은 대부분 테스트가 있고, DOM을 만지는 코드(`main.ts` 전체, 대화상자 모듈 9개)는 테스트가 없다.
조사 방법: 각 테스트 파일의 import 대상으로 대응표 생성, `grep -c "^\s*\(it\|test\)("`로 파일별 개수, `npm test`와 `cargo test -p mybooksort-core --offline` 실행.

### 6.1 실행 결과

| 명령 | 결과 |
|---|---|
| `npm test` (vitest 5.1.2) | Test Files 28 passed (28), Tests 323 passed (323), Duration 1.55s |
| `cargo test -p mybooksort-core --offline` | `test result: ok. 43 passed; 0 failed` (실행 0.15s, 빌드 캐시 사용) |
| `npx tsc --noEmit` | 오류 0 |

### 6.2 모듈 ↔ 테스트

| 모듈 | 테스트 파일 | 비고 |
|---|---|---|
| `search.ts` | `search.test.ts`(39) | |
| `floorplan/geometry.ts`, `floorplan/types.ts` | `floorplan.test.ts`(31), `planOverview.test.ts` | |
| `library.ts`, `csv.ts`, `api.ts`, `webdb.ts` | `library.test.ts`(26), `backupfile.test.ts`(22) | fake-indexeddb, 공유 fixture |
| `bookcase/model.ts` | `bookcase.test.ts`(23), `places.test.ts`, `backupfile.test.ts` | |
| `backupfile.ts` | `backupfile.test.ts` | `backup-v1.json`은 Rust와 공유 |
| `coverIcon.ts`, `cover.ts` | `coverIcon.test.ts`(21), `cover.test.ts`(6) | |
| `rowMenu.ts` | `rowMenu.test.ts`(12) | 키보드 규칙과 위치 계산만 |
| `tutorial.ts`, `locTag.ts`(+`llmPrompt.ts`), `toastHost.ts`(+`layoutDialog.ts`의 메시지 함수), `backup.ts`(+`pwa.ts`), `backNav.ts`, `places.ts`, `palettes.ts`, `copyMenu.ts`, `rowView.ts`, `planOverview.ts`, `cellSort.ts`, `bookView.ts`, `viewMode.ts`, `lastFloor.ts`, `inputMode.ts`, `emptyState.ts`, `releaseCheck.ts`, `pin.ts`, `where.ts` | 같은 이름의 `*.test.ts` | |
| 로케일 파일 | `i18n.test.ts`(1) | JSON을 직접 읽음, `i18n.ts`는 import하지 않음 |
| 테스트 없음 | — | `main.ts`, `appearance.ts`, `i18n.ts`, `icons.ts`, `layoutStrings.ts`, `select.ts`, `updater.ts`, `copyEditor.ts`, `moveAll.ts`, `placeList.ts`, `pvDrag.ts`, `tutorialDialog.ts`, `whereDialog.ts`, `bookcase/editor.ts`, `floorplan/editor.ts`, harness 2개 |

Rust: `core/src/lib.rs`, `backup.rs`, `locations.rs` 안의 `#[cfg(test)]` 43개. `tests/fixtures`를 TS와 함께 읽는다(`lib.rs:882,1052,1087,1113,1145`, `backup.rs`).

### 6.3 수동 확인뿐인 동작

| 동작 | 코드 위치 | 자동 테스트 |
|---|---|---|
| 목록 렌더(행, 고정 섹션, 150개 페이지, 더 보기) | `main.ts:292-383, 845-925` | 없음 (`rowView`, `emptyState` 순수 부분만) |
| 그리드 렌더(카드, 표지, 스니펫, 위치 스니펫) | `main.ts:286-290, 927-1000` | 없음 (`cover`, `coverIcon` 순수 부분만) |
| 휴지통(복원·영구 삭제·비우기, 표지가 책 정보를 열지 않음) | `main.ts:913-914, 970, 1706-1734` | 없음 |
| 선택 모드(보이는 것만 남기기, 전체 선택, 일괄 동작) | `main.ts:298-305, 1039-1162` | 없음 |
| 위치 탭(평면도, 층·책장 펼침, 칸 잘라내기, 책장 창, 칸 메뉴) | `main.ts:385-783` | 없음 (`places`, `planOverview`, `cellSort` 순수 부분만) |
| 대화상자(추가/수정, 책 정보, 확인, 가져오기 모드, 백업 모드, 도움말, 튜토리얼, 배치 편집기, 목록 창, 모두 옮기기) | `main.ts:1272-1682`, `layoutDialog.ts`, `placeList.ts`, `moveAll.ts`, `tutorialDialog.ts` | 없음 |
| 설정(렌더, 언어·모드·크기, 폴더, 사서 모드) | `main.ts:1736-1806, 2260-2290, 2431-2443` | 없음 |
| 백업/복원 UI 흐름(CSV·JSON 내보내기 분기, 가져오기 확인) | `main.ts:1283-1371, 1837-1900, 2304-2378` | 데이터 계층만(`backupfile.test.ts`, `library.test.ts`) |
| 서비스 워커/오프라인 | `scripts/pwa-plugin.ts`, `src/pwa.ts` | 빌드 산출물 정적 검사만(`check-web-build.mjs`) |
| 토스트(시간, 되돌리기, 모달 안으로 이동) | `main.ts:1220-1270` | 위치 선택 규칙만(`toastHost.test.ts`) |
| ⋮ 메뉴(열기·닫기·위치·바깥 탭·스크롤 닫기·포커스 복귀) | `main.ts:1002-1037, 2138-2159, 2171-2198` | 키 규칙과 위치 계산만(`rowMenu.test.ts`) |
| 메뉴와 토스트의 겹침 순서(`#main` isolation, `:has()` 해제) | `src/styles.css:246-249` | 없음 (0.8.2-A에서 헤드리스 스크린샷으로 1회 확인) |

### 6.4 0.8.2-D 특성화 테스트 후보 (위험도 순)

| 순위 | 대상 | 이유 | happy-dom 필요 |
|---:|---|---|---|
| 1 | `render()`의 목록/그리드/휴지통 분기: 고정 섹션 분리, 페이지 크기, `#btn-more`, 빈 상태 4종 | 분리 E에서 가장 먼저 흔들리는 곳, 사용자 눈에 바로 보임 | 예 |
| 2 | 선택 모드: 검색 변경 시 선택 정리(298-305), 전체 선택은 "보이는 전부", 선택 바 버튼 상태 | 숨은 레코드를 건드리지 않는다는 약속 | 예 |
| 3 | `#list` 클릭 위임: ⋮ → 메뉴 동작, 카드 탭 → 책 정보, 휴지통에서는 안 열림, 선택 모드에서는 토글 | 분기가 많고 data-act 이름에 의존 | 예 |
| 4 | 책 대화상자: 열기(보기/수정), 제목 오류, 중복 경고와 "그래도 저장", 위치 선택기 채우기 | 폼 상태 변수 3개가 얽힘 | 예 (`<dialog>.showModal`을 happy-dom이 얼마나 지원하는지 먼저 확인 필요) |
| 5 | `renderCard`/`renderTile`의 DOM 구조: id(`row-title-`, `row-more-`), aria 속성, data-act | 0.8.2-A 규칙(겉모양·id·접근성 유지)의 회귀 감시 | 예 |
| 6 | 위치 보기 렌더: 검색 중 빈 층·책장 숨김, 책장 기본 펼침 기준(20권) | 0.8.3 재설계 전 현재 동작 기록 | 예 (단 `clampCell`은 레이아웃 측정이 필요해 happy-dom으로는 의미 없음) |
| 7 | 토스트: 모달이 열려 있으면 그 안으로 이동, 닫히면 복귀, 되돌리기 버튼 | `placeToast` DOM 부분 | 예 |
| 8 | 설정 렌더: 팔레트 1개면 선택 숨김, 웹/모바일 분기 버튼 | | 예 |
| 9 | `exportCsvMobile` 분기(Android 브리지 → Web Share → 다운로드 → 클립보드) | 기기마다 다른 경로, 수동 확인만 가능했던 곳 | 일부 (File/navigator 대역만 있으면 됨) |
| 10 | 순수 로직으로 뽑을 수 있는 것: `computeHits` 정렬, `scopeNote`, `toggleTagInQuery`의 토큰 처리, 태그 입력 `commit`의 분리 규칙, `mergeRanges`, `dupKey` | 분리 때 함께 순수 모듈로 옮기면 DOM 없이 테스트 가능 | 아니오 |
| 11 | 서비스 워커: `pwa-plugin.ts`가 만드는 `sw.js`의 precache 목록과 캐시 이름 | 현재 `check-web-build.mjs`가 빌드 후 검사 | 아니오 |

D의 조건(happy-dom은 `tests/`에서만, 파일별 `// @vitest-environment happy-dom`)과 충돌하는 후보는 없다. 기준 환경은 `vite.config.ts:17`의 `environment: "node"`.

---

## 7. 의존성 표

요약: npm 10개(런타임 4, dev 6), Rust 직접 의존 13종(core 6, src-tauri 9, `serde`·`serde_json`은 양쪽에 있음), Python은 별도 파일 없이 셸 스크립트 안에만 있다. 사용처를 못 찾은 의존성은 없다.
조사 방법: `package.json`, `core/Cargo.toml`, `src-tauri/Cargo.toml` 읽기. npm은 import 그래프(5절)의 `pkg:` 노드와 설정 파일 검색, Rust는 `git grep -cE "\b<crate>(::|!|…)"`(이름의 `-`는 `_`로), Python은 `grep -n "python\|fontTools" scripts`. 네트워크 조회(npm audit 등)는 하지 않았다.

### 7.1 npm (`package.json`)

| 이름 | 용도 | dev 전용 | 쓰이는 파일 | 대체·제거 가능성 |
|---|---|---|---|---|
| `@tauri-apps/api` | 데스크톱·APK에서 Rust 명령 호출(`invoke`) | 아니오 | `src/api.ts:62`(동적) | 불가(앱 셸의 핵심) |
| `@tauri-apps/plugin-opener` | 데이터 폴더 열기, 릴리스 페이지 열기 | 아니오 | `src/main.ts:1906,1946`(동적) | 불가(대안은 Rust 명령 직접 작성) |
| `@tauri-apps/plugin-process` | 업데이트 후 재시작 | 아니오 | `src/updater.ts:27`(동적) | 불가(데스크톱 업데이트 기능 유지 시) |
| `@tauri-apps/plugin-updater` | 데스크톱 자동 업데이트 | 아니오 | `src/updater.ts:12`(동적) | 불가(같음) |
| `@tauri-apps/cli` | `tauri` 명령(빌드, 아이콘, Android) | 예 | `package.json` `tauri`/`icons`, `scripts/android-build.sh`, `release.yml`(tauri-action) | 불가 |
| `@types/node` | `node:fs` 등 타입 | 예 | `tsconfig.json` `types`, 테스트 6개, `vite.config.ts`, `scripts/pwa-plugin.ts` | 불가 |
| `fake-indexeddb` | IndexedDB(웹 저장소) 테스트 | 예 | `tests/backupfile.test.ts`, `tests/library.test.ts` | 불가(웹 저장소 테스트 유지 시) |
| `typescript` | 타입 검사(`tsc --noEmit`) | 예 | `build`, `build:web`, `typecheck` | 불가 |
| `vite` | 번들러, 개발 서버 | 예 | `vite.config.ts`, `scripts/pwa-plugin.ts`(타입) | 불가 |
| `vitest` | 단위 테스트 | 예 | `tests/*.test.ts` 28개, `vite.config.ts`(`vitest/config`) | 불가 |

참고: 웹 빌드(`dist-web`)에도 Tauri 플러그인의 작은 청크(`core-*.js` 2,049바이트, `dist-js-*.js` 3개 합 1,506바이트)가 생기고 precache 목록에 들어간다. 웹에서는 실행되지 않는다(9절).

### 7.2 Rust (`Cargo.toml`)

| 크레이트 | 위치 | 용도 | dev/build 전용 | 쓰이는 파일 | 대체·제거 가능성 |
|---|---|---|---|---|---|
| `csv` | core | CSV 읽기·쓰기 | 아니오 | `core/src/lib.rs`, `core/src/backup.rs` | 불가(TS와 같은 규칙 유지 필요) |
| `rusqlite` (bundled) | core | SQLite 저장소 | 아니오 | `core/src/lib.rs`, `backup.rs`, `locations.rs` | 불가 |
| `serde` | core, src-tauri | 직렬화 derive | 아니오 | core 3파일, `src-tauri/src/lib.rs` (`derive(Serialize/Deserialize)` 18곳) | 불가 |
| `serde_json` | core, src-tauri | JSON 백업, 설정 파일 | 아니오 | core 3파일, `src-tauri/src/lib.rs:74,82` | 불가 |
| `thiserror` | core | 오류 타입 | 아니오 | `core/src/lib.rs:77` | 가능(손으로 `Display` 구현) 하지만 이득 작음 |
| `tempfile` | core | 테스트용 임시 폴더 | dev | `core/src/backup.rs:364`, `core/src/lib.rs:937` 등 | 불가(테스트 유지 시) |
| `tauri-build` | src-tauri | 빌드 스크립트 | build | `src-tauri/build.rs` | 불가 |
| `mybooksort-core` | src-tauri | 저장소 계층 | 아니오 | `src-tauri/src/lib.rs` | 불가 |
| `tauri` | src-tauri | 앱 셸 | 아니오 | `src-tauri/src/lib.rs`, `main.rs` | 불가 |
| `tauri-plugin-opener` | src-tauri | 폴더·URL 열기 | 아니오 | `src-tauri/src/lib.rs` | 불가(npm 쪽과 짝) |
| `rfd` | src-tauri(데스크톱만) | 파일 선택 대화상자 | 아니오 | `src-tauri/src/lib.rs` | 가능(tauri-plugin-dialog) 하지만 교체 비용 |
| `tauri-plugin-process` | src-tauri(데스크톱만) | 재시작 | 아니오 | `src-tauri/src/lib.rs` | 불가(npm 쪽과 짝) |
| `tauri-plugin-updater` | src-tauri(데스크톱만) | 자동 업데이트 | 아니오 | `src-tauri/src/lib.rs` | 불가(npm 쪽과 짝) |

### 7.3 Python (`scripts/*.py` 파일은 없음)

| 위치 | 모듈 | 용도 | 실행 환경 | 대체·제거 가능성 |
|---|---|---|---|---|
| `scripts/make-font-subset.sh:16-28` | 표준 `glob`, `sys` | UI에 쓰인 한글·기호 문자 모으기 | Will의 PC에서 수동 | — |
| `scripts/make-font-subset.sh:31,41` | `fontTools`(+ `brotli`), 외부 패키지 | woff2 서브셋, 굵기 축 자르기 | Will의 PC에서 수동 | 불가(대안 도구도 외부 설치 필요) |
| `scripts/android-build.sh:40-46` | 표준 `sys` | AndroidManifest에 FileProvider 삽입 | CI(`ci.yml` android, `release.yml` android) | 가능(sed/awk) 하지만 현재 방식이 더 안전 |

그 밖의 외부 도구: `rsvg-convert`(`make-android-icons.sh`, `make-pwa-icons.sh`, 수동), `jq`(`.claude/hooks/*`, 없으면 훅이 모든 것을 막음).

사용처를 못 찾은 의존성: **없음**.

---

## 8. CI와 보호 장치

요약: 워크플로 5개(job 14개: ci 4, security 2, release 5, web-release 2, pack-signatures 1)와 `dependabot.yml`. 모든 `.github/**`는 Will만 수정한다(`guard-edit.sh`가 `/.github/`를 막음). 릴리스와 웹 배포는 `release` Environment 승인 없이는 시작되지 않는다.
조사 방법: `.github/workflows/*.yml`, `.github/dependabot.yml`, `.claude/hooks/*.sh`, `.claude/settings.json`을 읽음(수정 안 함).

### 8.1 `ci.yml` (push to main, 모든 PR) — 수정: Will만

| job | step | 검사 내용 | 실패 조건 | secret/Environment |
|---|---|---|---|---|
| frontend | checkout, setup-node(lts, npm 캐시) | | | 없음 |
| | `npm ci` | 잠금 파일대로 설치 | lockfile 불일치 | |
| | `npm run check-version` | `package.json`·`Cargo.toml`·`tauri.conf.json` 버전 일치 | 불일치 | |
| | `npm run typecheck` | `tsc --noEmit` | 타입 오류 | |
| | `npm test` | vitest | 테스트 실패 | |
| | `npm run build`, `npm run build:web` | 데스크톱·웹 번들 | 빌드 오류(각각 tsc 포함) | |
| | `node scripts/check-web-build.mjs` | manifest, 아이콘, 인라인 script 금지, precache 목록, 표지 스프라이트 포함, 캐시 버전 | 항목 하나라도 실패 | |
| core (ubuntu/macos/windows) | rust-toolchain stable, rust-cache, `cargo test -p mybooksort-core` | 저장소 계층 3개 OS | 테스트 실패 | 없음 |
| shell (ubuntu-22.04) | apt 의존성, `npm ci`, `npm run build`, `cargo check -p mybooksort` | Tauri 셸 컴파일 | 컴파일 오류 | 없음 |
| android (ubuntu-22.04) | Java 17, Rust aarch64-linux-android, NDK 찾기, `npm ci`, `scripts/android-build.sh debug`, artifact 업로드 | 디버그 APK 빌드(Kotlin 포함, 디버그 키) | 빌드 오류, APK가 정확히 1개가 아님 | 없음 |

### 8.2 `security.yml` (push to main, PR, 매주 월 03:17, 수동) — 수정: Will만

| job | step | 검사 내용 | 실패 조건 | 비고 |
|---|---|---|---|---|
| npm-audit | `npm audit --omit=dev` | 런타임 npm 취약점 | 권고 존재 | `continue-on-error: true`(경고만) |
| cargo-audit | `cargo install cargo-audit --locked`, `cargo audit` | Rust 취약점 | 권고 존재 | `continue-on-error: true`, cargo-audit 버전 고정 없음(10절 S3) |

### 8.3 `release.yml` (`v*` 태그 push, 수동) — 수정: Will만

| job | 의존 | step | 검사 내용 / 하는 일 | 실패 조건 | secret/Environment |
|---|---|---|---|---|---|
| approve | — | echo | 수동 승인 게이트 | 승인 거부 | Environment `release`, `permissions: {}` |
| release (macOS arm64, macOS x64, ubuntu-22.04, windows) | approve | setup, apt(리눅스), `npm ci` | | | |
| | | `node scripts/check-version.mjs "<tag>"` (태그일 때만) | 버전 = 태그 | 불일치 | |
| | | `tauri-apps/tauri-action@1deb371…` (v1.0.0) | 설치본 빌드, 초안 릴리스, `latest.json` 업로드(`uploadUpdaterJson: true`, 118줄) | 빌드 오류 | `GITHUB_TOKEN`, `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` |
| android | release | Java/Rust/NDK, `npm ci`, check-version, `android-build.sh release`, artifact, `gh api`로 초안 릴리스에 APK 첨부 | 서명 APK 빌드·첨부 | 빌드 오류, 릴리스 없음 | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `GITHUB_TOKEN` |
| signatures | release, android | `scripts/pack-signatures.sh` | `*.sig`를 zip 하나로 | 스크립트 오류 | `GITHUB_TOKEN` (태그 + release 성공일 때만) |
| checksums | release, android, signatures | `make-checksums.sh`, `attest-build-provenance`, 업로드 | SHA256SUMS.txt, 빌드 출처 증명 | 스크립트·증명 오류 | `GITHUB_TOKEN`, `id-token: write`, `attestations: write` |

### 8.4 `web-release.yml` (`v*` 태그 push) — 수정: Will만

| job | step | 하는 일 | 실패 조건 | secret/Environment |
|---|---|---|---|---|
| approve | echo | 수동 승인 | 승인 거부 | Environment `release` |
| deploy-branch | `npm ci`, `npm test`, `npm run build:web`, `check-web-build.mjs` | 웹 검사 | 실패 시 배포 안 함 | `contents: write`(워크플로 기본) |
| | `git push origin "${GITHUB_SHA}:refs/heads/release" --force` | `release` 브랜치를 태그로 이동 → Vercel 프로덕션 배포 | 푸시 실패 | `GITHUB_TOKEN` |

### 8.5 `pack-signatures.yml` (수동, 입력 `tag`) — 수정: Will만

| job | step | 하는 일 | secret |
|---|---|---|---|
| pack | `scripts/pack-signatures.sh "$TAG"` | 기존 릴리스의 `*.sig` 정리 | `GITHUB_TOKEN` |

### 8.6 `dependabot.yml` — 수정: Will만

github-actions(커밋 SHA 고정 갱신, 묶음), cargo(minor/patch 묶음), npm(minor/patch 묶음), 모두 매주.

### 8.7 보호 장치 요약 (읽기만 함)

| 장치 | 막는 것 |
|---|---|
| `.claude/hooks/guard-bash.sh` | `git push`, `git tag`(목록 제외), `gh release/workflow/api/secret/variable/auth/repo/ruleset`, `gh run rerun/cancel/delete`, `gh pr merge/close`, `npm run bump`/`publish`/`version`, `--no-verify`, `git reset --hard`·`clean -f`·`branch -D`·`checkout -- `·`restore .`, `sudo`, `curl`/`wget`, `rm -r`. `claude/*`가 아닌 브랜치에서 commit/merge/rebase/cherry-pick/am. `jq`가 없으면 전부 막음 |
| `.claude/hooks/guard-edit.sh` | Edit/Write 대상: `/.github/`, `SECURITY.md`, `CODE_SIGNING_POLICY.md`, `LICENSE`, `vercel.json`, `src-tauri/tauri.conf.json`, `package-lock.json`, `Cargo.lock`, `/.env`, `.key`, `.jks`, `keystore.properties`, `/.git/`, `/.claude/settings`, `/.claude/hooks/` |
| `.claude/settings.json` | 기본 plan 모드, auto/bypass 모드 비활성. allow: 테스트·빌드·검사·`git switch -c claude/*`·`git add/commit`·`gh run list/view`. ask: `npm install/i/uninstall`, `cargo add/remove`, `git checkout/stash/restore/merge/rebase`, `Edit(package.json)`. deny: push·tag·reset --hard·clean·branch -D·gh release/workflow/api/run rerun/cancel/pr merge·bump·publish·sudo·`rm -rf`·curl·wget, `.env`·키·keystore·`~/.ssh` 읽기와 수정 |
| CLAUDE.md 3절 | 위 목록 + 버전 편집(`package.json`, `src-tauri/Cargo.toml`), `.github/**`, 의존성 설치는 규칙으로만 금지 |

관찰:
- `src-tauri/Cargo.toml`·`core/Cargo.toml`의 버전 줄과 `package.json`은 훅으로 막혀 있지 않다(규칙과 `ask` 권한으로만 보호).
- 이번 세션에서 `guard-bash.sh`가 grep 검색어 안의 `git push` 문자열도 막았다(정규식이 명령 전체를 검사). 안전 쪽 오탐이며, 그 검색은 하지 않았다(부록 B).

---

## 9. 번들과 산출물 기준선

요약: 데스크톱 번들 624,556바이트(9파일), 웹 번들 640,573바이트(16파일). 가장 큰 것은 폰트 317,348바이트와 메인 JS 222,899바이트(gzip 73.09 kB). 0.8.2-D 전후 비교의 기준값이다.
조사 방법: `npm run build`, `npm run build:web`(둘 다 성공), `find dist dist-web -type f -printf '%s\t%p\n'`, vite 출력의 gzip 값, `dist-web/sw.js`의 `FILES` 배열. `node scripts/check-web-build.mjs` → "Web build check passed.", `npm run check-version` → "Versions consistent: 0.8.1". 파일 이름의 해시는 빌드마다 바뀔 수 있다.

| 구분 | `dist` (데스크톱/APK) 바이트 | `dist-web` (PWA) 바이트 | gzip (vite 출력) |
|---|---:|---:|---|
| JS 메인 `index-*.js` | 222,899 | 222,899 | 73.09 kB |
| JS Tauri 청크 4개 (`core-*`, `dist-js-*` ×3) | 3,555 | 3,555 | 0.87 + 0.12 + 0.20 + 0.53 kB |
| JS `sw.js` | — | 1,556 | — |
| **JS 합계** | **226,454** | **228,010** | |
| CSS `index-*.css` | 52,278 | 52,278 | 10.81 kB |
| 폰트 `PretendardSubset-*.woff2` | 317,348 | 317,348 | (압축 형식) |
| HTML `index.html` | 23,660 | 24,154 | 4.70 kB / 4.83 kB |
| 아이콘 5개 | — | 13,348 | — |
| `manifest.webmanifest` | — | 619 | — |
| `fonts/LICENSE-Pretendard.txt` | 4,816 | 4,816 | — |
| **합계** | **624,556 (9파일)** | **640,573 (16파일)** | |

`sw.js` precache 목록(16개, 캐시 이름 `mybooksort-578d559d4b8b`): `/`, `/assets/PretendardSubset-CaFE3bYh.woff2`, `/assets/core-CJBS1g-t.js`, `/assets/dist-js-BDHQ4hYY.js`, `/assets/dist-js-BSZYaBpo.js`, `/assets/dist-js-BZq_ytQS.js`, `/assets/index-BBMb2nM2.css`, `/assets/index-D8Ucar6D.js`, `/fonts/LICENSE-Pretendard.txt`, `/icons/apple-touch-icon.png`, `/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/icon-maskable-512.png`, `/icons/icon.svg`, `/index.html`, `/manifest.webmanifest`.

- woff2는 현재 precache에 들어 있지만 `check-web-build.mjs`는 이를 검사하지 않는다(ROADMAP E의 작은 일 목록에 이미 있음).
- 웹 빌드 변환 모듈 수: 68 (vite 출력 "68 modules transformed").

---

## 10. 범위 밖 발견 (고치지 않음)

요약: 버그 의심 2건, 주석 문제 2건, 문서·코드 불일치 8건, 보안 관찰 6건. 모두 읽기만 했고, 실행해서 재현하지 않은 것은 "의심"으로 적었다.
조사 방법: `main.ts` 정독, `git grep`, README·design.md·ROADMAP·release-checklist 대조, `git log -S`로 이력 확인.

### 10.1 버그 의심

| # | 내용 | 위치 | 증거 | 상태 |
|---|---|---|---|---|
| B1 | 추가/수정 대화상자의 중복 경고가 저자 `N/A`를 "저자 미상"으로 보지 않음. 저장된 책은 저자 `""`인데 입력 저자 `N/A`는 그대로 비교되어 경고가 안 뜰 수 있음 | `src/main.ts:1459-1461, 1667-1668` | `library.ts:38` 주석: blank 또는 `"N/A"`는 unknown. `dupKey`는 입력을 정규화하지 않음 | 의심, 실행 확인 안 함 |
| B2 | `release.yml`을 수동 실행(`workflow_dispatch`)하면 `tagName`이 브랜치 이름(예: `main`)이 되고 버전 검사는 건너뜀 | `.github/workflows/release.yml:15, 69, 77` | `tagName: ${{ github.ref_name }}`, check-version은 `if: startsWith(github.ref, 'refs/tags/')` | 의심, 실행 안 함 |
| C1 | 문서 주석 3개가 연달아 있고 앞의 2개는 `exportCsvMobile` 설명인데 `AndroidFiles` 위에 붙어 있음 | `src/main.ts:1808-1810` | 1832-1836에 같은 함수의 주석이 또 있음 | 주석 문제 |
| C2 | 주석 끝에 짝 없는 백틱 | `src/main.ts:534` (`…within the page's CSP\``) | | 주석 문제 |

### 10.2 문서와 코드의 불일치

| # | 문서 | 코드 | 증거 |
|---|---|---|---|
| D1 | `README.md:18` "the pin button on a card" | 고정은 ⋮ 메뉴 항목 | `src/main.ts:916`, `.pin-btn` 요소 없음(3.2) |
| D2 | `README.md:102` "with a "Matched in: …" line" | 그 줄은 없음 | `docs/design.md` 4.1 "Matched in 줄은 없다", `search.matchedIn` 미사용(3.3) |
| D3 | `docs/design.md:92` "고정 버튼(`.pin-btn.pinned`)" | 고정 버튼 없음 | 3.2 |
| D4 | `docs/ROADMAP.md:46` "`.pin-btn` CSS (3 rules)" | 4규칙 | `src/styles.css:135,136,722,723` |
| D5 | `docs/ROADMAP.md:8` 0.8.2-A "push 대기" | 이미 main에 병합 | `bd81607 Merge pull request #20 from williamEKim/claude/grid-perf` |
| D6 | `docs/ROADMAP.md:47` "add `assets/fonts-src/` to `.gitignore`"; `docs/release-checklist.md:50` "It is not in `.gitignore`" | 이미 들어 있음 | `.gitignore:22 assets/fonts-src`(커밋 `d4cf6ee`), `git status --ignored`에 `!! assets/fonts-src/` |
| D7 | README에 그리드 보기·보기 전환 설명이 없음 | 기본 보기가 그리드 | `docs/design.md` 4.2, `src/viewMode.ts`; `grep -n -i grid README.md`는 배치 격자 설명만 |
| D8 | `release.yml:103` 릴리스 본문 iPhone 3단계가 "Export CSV"만 안내 | 전체 백업(JSON)이 있음 | `src/main.ts:2349-2378`(`s-bsave`, `s-bexport`) |

### 10.3 보안 관찰

| # | 내용 | 위치 | 판단 |
|---|---|---|---|
| S1 | 앱 내 네트워크 요청은 GitHub 릴리스 확인뿐 | `src/releaseCheck.ts:35`(`fetch`), `tauri-plugin-updater` | CLAUDE.md 3절과 일치 |
| S2 | `innerHTML` 7곳: 정적 템플릿 5개(`layoutDialog.ts:49`, `moveAll.ts:24`, `placeList.ts:43`, `main.ts:604`, `floorplan/editor.ts:62`), 내부 카운터만 넣는 1개(`bookcase/editor.ts:58`, `${uid}` = `bc${++instance}`), 빌드 때 넣는 SVG 1개(`main.ts:956`). 사용자 데이터 보간 없음 | 각 줄 | 문제 없음. 행·카드는 `textContent`/`h()`만 씀(`main.ts:124`) |
| S3 | `cargo install cargo-audit --locked`에 버전 고정이 없음 | `.github/workflows/security.yml:36` | 공급망 관점의 관찰. 다른 action은 SHA 고정 |
| S4 | `android-build.sh`의 `python3`에 `-I`가 없음 (`make-font-subset.sh`는 `-I` 사용) | `scripts/android-build.sh:40` | CI 안에서 고정 입력만 다루므로 영향 작음 |
| S5 | Tauri CSP에 `object-src`, `base-uri`, `frame-ancestors`가 없음(웹 CSP에는 있음). 둘 다 `style-src 'unsafe-inline'` | `src-tauri/tauri.conf.json`(`"csp"`), `vercel.json` | 관찰만. 보호 파일이라 변경은 Will |
| S6 | `web-release.yml`이 `GITHUB_TOKEN`으로 `release` 브랜치를 강제 푸시 | `.github/workflows/web-release.yml:38` | 설계대로(승인 게이트 뒤). 기록만 |

---

## 11. Will 결정 표

요약: 삭제 후보 9묶음과 유지 권장 7묶음. "O/X" 칸에 O(진행) 또는 X(안 함)만 적으면 된다. 삭제는 모두 0.8.2-E에서 한 커밋씩 하고, 되돌리기는 그 커밋의 `git revert`로 한다.

| # | 항목 | 위치 | 근거 요약 | 확신도 | 권장 | 되돌리기 | O/X |
|---:|---|---|---|---|---|---|---|
| 1 | `.pin-btn` CSS 4규칙 | `src/styles.css:135,136,722,723` | 클래스 사용 0건, 고정은 ⋮ 메뉴로 이동 | 확실 | 삭제 (D3·D4 문서도 함께 고침) | `git revert` | |
| 2 | `#where-dialog`, `.wh-sec` | `src/styles.css:664-665` | 사용 0건, 위치 창은 v0.6.0에서 책 정보로 통합 | 확실 | 삭제 | `git revert` | |
| 3 | `search.matchedIn` | `src/locales/en.json:41`, `ko.json:41` | 사용 0건, design.md 4.1에서 제거된 기능 | 확실 | 삭제 (README D2도 함께) | `git revert` | |
| 4 | `field.title/author/publisher/tags/description` | `en.json`·`ko.json:43-47` | 사용 0건, `field.` 조합 없음 | 확실 | 삭제 | `git revert` | |
| 5 | `select.none` | `en.json`·`ko.json:85` | 사용 0건 | 확실 | 삭제 | `git revert` | |
| 6 | `toast.exportedN` | `en.json`·`ko.json:97` | 사용 0건(`toast.exportedTo`가 대신 쓰임) | 확실 | 삭제 | `git revert` | |
| 7 | `where.none`, `where.title` | `en.json`·`ko.json:253, 305` | 사용 0건, 옛 위치 창의 문구로 보임 | 확실 | 삭제 | `git revert` | |
| 8 | `main.ts`의 `dupKey` → `library.ts`의 `dedupeKey` 사용 | `src/main.ts:1459-1461` | 같은 코드 두 벌(4절 #1) | 확실(동일함) | Will 확인 (B1을 고칠지와 함께 결정. 고치면 동작 변경이라 0.8.2 범위 밖) | `git revert` | |
| 9 | 4절 #2~#6 작은 중복 정리 | 4절 표 | 합계 약 35줄 | 가능성 높음(동작 같음) | E의 `main.ts` 분리 때 해당 모듈과 함께 | `git revert` | |
| 10 | 정리 모드(끌어놓기) 코드 | `src/pvDrag.ts`(144줄), `src/main.ts`(약 30줄), 로케일 4키(297-300), CSS 5규칙(653-657) | `ARRANGE_ENABLED = false`, 주석이 "코드는 남긴다" | 확실(실행 안 됨) | Will 확인 (0.8.3에서 쓸지) | `git revert` | |
| 11 | `legacy/palettes/` (cappuccino, slate) | `legacy/palettes/*.css` | 앱에 포함 안 됨, 팔레트 선택 아이디어의 출발점 | — | Will 결정 대기 | git 이력 | |
| 12 | `package.json`의 `preview`, `preview:web` | `package.json:9,17` | 언급 0건, 개발 편의 | 확실(참조 없음) | 유지 | — | |
| 13 | `make-android-icons.sh`, `make-pwa-icons.sh` | `scripts/` | 참조 0건이지만 커밋된 아이콘을 다시 만드는 수동 도구 | — | 유지 (F의 가이드에 사용법 기록) | — | |
| 14 | 테스트에서만 쓰는 export 38개 | 3.1 | 테스트용 접점 | — | 유지 | — | |
| 15 | 자기 파일에서만 쓰는 export 66개 | 3.1 | `export`만 불필요, 대부분 타입 | — | 유지 (분리 때 필요해질 수 있음) | — | |
| 16 | `assets/cover-icons.json` | `assets/` | 테스트만 참조, 원본 자산 | — | 유지 | — | |

문서만 고치는 항목(삭제 아님, E의 작은 일 또는 F에서): D1~D8, C1, C2.

---

## 부록 A. "미사용" 항목 무작위 5개 재검색

선정: 3절·11절의 미사용 16개 항목을 `unused.txt`에 적고 `shuf -n5 --random-source=<"0.8.2-audit" 반복 바이트>`로 선택. 재검색은 1차와 다른 방법(`git grep -nF`, 저장소 전체)으로 했다.

| 선택된 항목 | 명령 | 결과 |
|---|---|---|
| `.pin-btn` (`styles.css:135`) | `git grep -nF "pin-btn" -- .` | 6건: `docs/ROADMAP.md:46`, `docs/design.md:92`, `src/styles.css:135,136,722,723`. docs·locales·styles.css 제외 0건 |
| `#where-dialog` | `git grep -nF "where-dialog" -- .` | 1건: `src/styles.css:664`. 제외 후 0건 |
| `search.matchedIn` | `git grep -nF "matchedIn" -- .` | 3건: `docs/ROADMAP.md:46`, `src/locales/en.json:41`, `src/locales/ko.json:41`. 제외 후 0건 |
| `.pin-btn .ico` (`styles.css:722`) | 위 `pin-btn` 검색과 같음 | 같음 |
| `select.none` | `git grep -nF "select.none" -- .` | 3건: `docs/ROADMAP.md:46`, `en.json:85`, `ko.json:85`. 제외 후 0건 |
| 동적 조합 재확인 | `git grep -nE 'pin-\$\{\|where-\$\{\|matched\$\|select\.\$\{\|"select\." *\+' -- src` | 0건 |

5개 모두 1차 판단과 같다.

## 부록 B. 사용한 명령과 막힌 것

| 명령 | 결과 |
|---|---|
| `git switch -c claude/audit main` | 성공 (HEAD `12faf29`) |
| `node <scratchpad>/inventory.mjs .`, `node <scratchpad>/analyze.mjs . <scratchpad>`, `node <scratchpad>/imports-precise.mjs .` | 저장소 밖 스크립트, 커밋 안 함 |
| `npx tsc --noEmit` | 오류 0 |
| `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` | 오류 0 (CLI 플래그만, tsconfig 수정 없음) |
| `npm test` | 28 파일, 323 통과, 1.55s |
| `cargo test -p mybooksort-core --offline` | 43 통과 |
| `npm run build`, `npm run build:web` | 성공 (`dist/`, `dist-web/`는 gitignore, 커밋 안 함) |
| `node scripts/check-web-build.mjs` | "Web build check passed." |
| `npm run check-version` | "Versions consistent: 0.8.1" |
| `git grep …`, `grep …`, `find …`, `git log -S …` | 위 각 절에 기록 |
| **막힘**: README·`scripts/bump-version.mjs`·release-checklist에서 푸시 안내 문구와 `Cargo.lock` 언급을 찾는 grep | 검색어에 `git push`가 들어 있어 `guard-bash.sh`가 차단. 우회하지 않았다. 그래서 ROADMAP E의 "bump 스크립트의 `git push --tags` 안내" 항목은 이 감사에서 **확인하지 않았다** |

하지 않은 것: 네트워크 조회(`npm audit`, `cargo audit`), 의존성 설치, 기기(iPhone·Android·데스크톱) 확인, 성능 측정.

