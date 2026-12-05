# Roadmap (owned by Will)

Claude Code: read this file at the start of a task. Build ONLY what is under "Approved now" or what Will names in the message.
Everything under "Proposed" is a draft direction, not permission to build. Only Will moves items to "Approved now".

## Approved now

0.7.0-A: 디자인 기반 (radius 토큰, alpha 테두리, 다크모드 surface 3단계, 아이콘 체계 통일, 모바일 태그 행 가장자리 fade 마스크)
0.7.0-B: 튜토리얼 팝업 (1-4단계, "다음에도 보기" 체크박스, 도움말 항목에서 열기, 텍스트+아이콘만)
0.7.0-C: 빈 상태 개선, 샘플 데이터 가져오기
(README/설치 페이지 스크린샷, 베타 공지는 Will이 직접 함. 만들지 말 것)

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

## Rules for this file

- Claude Code may propose edits to "Ideas" in its reply, but never edits this file. Will edits it.
