# Roadmap (owned by Will)

Claude Code: read this file at the start of a task. Build ONLY what is under "Approved now" or what Will names in the message.
Everything under "Proposed" is a draft direction, not permission to build. Only Will moves items to "Approved now".

## Approved now

0.7.0-release: 릴리스 노트 초안과 릴리스 체크리스트 작성

## Proposed (not approved)

### 0.7.0 first impression
- Design foundation: radius tokens (concentric radius), alpha borders, dark-mode depth (3 surface levels), one icon system (24px box, stroke 2, rounded; replace text glyphs), edge-fade masks on scrolling rows (mobile tag row), `dvh` for `.dialog-body`.
- Tutorial popup (steps 1-4, "show next time" checkbox, opened from a help item; text + icons; screenshots only at 1.0.0).
- Better empty state, sample data import.
- README / install page hero screenshots.
- Then: announce as a beta for feedback.

### 0.8.0 data
- E-doc / e-book storage, reference-first (link/path + metadata; file attach only where storage allows; PWA is limited).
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

- Multiply blending (only useful once book covers exist).
- Sync between devices (stays manual via CSV/backup for now).
- snippet 끝 공백 trim 시 하이라이트 위치가 어긋나는 문제 수정
- `-#tag` 제외 검색에 대한 테스트 추가
- `.wh-grid`의 opacity 처리 검토
- 사용하지 않는 locale 키 `select.none` 제거
- `#sample` 검색이 접두사로 매칭되어 `samples`, `sample-x` 같은 태그도 잡히는 문제 (샘플 삭제·검색 시 충돌 가능)
- KS X 1001 밖의 희귀 한글이 폴백 폰트로 표시됨 (Pretendard 서브셋 한계). 필요하면 서브셋 범위 확대 검토
- UI에 새 글자를 추가했을 때 서브셋에 없는 문자를 잡아내는 검사 (scripts/make-font-subset.sh의 누락 문자 보고를 테스트나 CI로 승격)
- scripts/check-web-build.mjs에 sw.js 프리캐시에 woff2가 있는지 확인하는 항목 추가
- .gitignore에 assets/fonts-src/ 추가 (원본 폰트 실수 커밋 방지)
- CLAUDE.md에 "계획과 질문은 한국어로, 코드·경로·명령은 원문 그대로" 한 줄 추가
- docs/web-deploy.md에 `release` Environment 승인 단계와 CI 대기 순서 추가 (README와 일치시키기)
- README "Releasing"에 Cargo.lock 확인 단계 추가, bump 스크립트의 `git push --tags` 안내를 `git push origin vX.Y.Z`로 정리
- Tauri 업데이트로 Android 빌드의 AGP 9 deprecated 옵션(`android.newDsl=false` 등, AGP 10에서 제거 예정) 해소 확인. 업데이트 후 CI android job의 경고 재확인
- CI android job에 Gradle 배포판/의존성 캐시 추가 (빌드 시간 단축, `.github/` 수정 필요)

## Rules for this file

- Claude Code may propose edits to "Ideas" in its reply, but never edits this file. Will edits it.
