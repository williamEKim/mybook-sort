# mybooksort 0.8.2

A maintenance release: smoother grid scrolling on iPhone, one scrolling fix in list view, and a lot of internal tidying. Nothing else changes in how the app looks or works.

No data or schema changes. Existing libraries and backups work as before.

## Highlights

- **Smoother grid scrolling.** On iPhone, scrolling the grid with a large library (we measured 267 books) used to stutter. Slow frames dropped from about 45 to 7 over an 8-second scroll, about the same as list view.

## Fixes

- **List view no longer scrolls the whole page.** At the end of a long list, the page behind the list could also scroll down and leave empty space. The list now scrolls by itself. This was visible on iPhone Safari and in the installed web app.
- **English backup button.** In the browser (web) version, "Save full backup to device" is now "Save full backup", so the three backup buttons stay one line each on a phone. Korean is unchanged.

## Under the hood

- The app's main source file was split into smaller modules, with tests added around the screens that were split (427 tests now, up from 323). A maintainer guide, `docs/maintainers.md`, describes the new structure.
- Unused styles, texts and code were removed, and a few comments and docs were corrected.
- Build tools were updated (vite 8.4.1, GitHub Actions setup-node 7.2.0).

## Good to know

- Sort and format filters are still not saved between sessions.
- Keyboard and screen-reader improvements (Tab order on small screens, arrow-key navigation in the bottom bar) are planned for 0.9.0.

---

# mybooksort 0.8.2 (한국어)

아이폰에서 그리드 스크롤을 부드럽게 하고, 목록 보기의 스크롤 문제를 고쳤으며, 내부 코드를 크게 정리한 유지보수 릴리스입니다. 앱의 모양과 사용 방법은 그대로입니다.

데이터와 스키마는 바뀌지 않았습니다. 기존 서재와 백업은 그대로 사용할 수 있습니다.

## 주요 변경

- **그리드 스크롤이 부드러워졌습니다.** 아이폰에서 책이 많을 때(측정은 267권) 그리드를 스크롤하면 끊기던 문제를 줄였습니다. 8초 스크롤 동안 느린 프레임이 약 45개에서 7개로 줄었고, 목록 보기와 비슷한 수준입니다.

## 수정

- **목록 보기에서 페이지 전체가 같이 스크롤되던 문제.** 긴 목록의 끝에서 목록 바깥의 페이지까지 아래로 스크롤되어 빈 공간이 보였습니다. 이제 목록만 스크롤됩니다. 아이폰 Safari와 설치한 웹 앱 모두에서 나타나던 문제입니다.
- **영어 백업 버튼.** 브라우저(웹) 버전에서 "Save full backup to device"가 "Save full backup"으로 바뀌어, 휴대폰에서 백업 버튼 세 개가 각각 한 줄에 들어갑니다. 한국어는 그대로입니다.

## 내부 정리

- 앱의 주 소스 파일을 작은 모듈로 나누고, 나눈 화면마다 테스트를 추가했습니다(테스트 323개에서 427개로). 새 구조는 `docs/maintainers.md`에 정리했습니다.
- 쓰지 않는 스타일, 문구, 코드를 지웠고 일부 주석과 문서를 바로잡았습니다.
- 빌드 도구를 업데이트했습니다(vite 8.4.1, GitHub Actions setup-node 7.2.0).

## 알아 둘 점

- 정렬과 형식 필터는 세션 사이에 저장되지 않습니다.
- 키보드와 스크린리더 개선(작은 화면의 Tab 순서, 하단 바 방향키 이동)은 0.9.0에서 다룹니다.