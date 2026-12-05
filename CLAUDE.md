# mybooksort: rules for Claude Code

mybooksort is a local-first book/document record app. Tauri 2 desktop + Android APK, plus a PWA (mybooksort.wkim.dev).
Rust core crate (`core/`, SQLite) + TypeScript UI (Vite, vitest). Web build uses IndexedDB (`src/webdb.ts`).
The maintainer is Will (GitHub `williamEKim`). Reply to Will in Korean. No praise or compliments. Keep answers short.
Code, comments, commit messages and file contents stay in English unless a locale file.

## 1. Who decides what (most important)

- Will decides WHAT to build and WHEN to release. You never decide direction.
- Work only on what Will names in the current message, or on items under "Approved now" in `docs/ROADMAP.md`.
- Anything else you notice (bugs, cleanups, better designs, new features) goes into your reply as a short suggestion. Never implement it unasked.
- Never add features, settings, dependencies, files or refactors "while you are there". One task = one purpose = one small diff.
- If the request is ambiguous, ask a question and wait. Do not guess and build.

## 2. How every task runs

1. Plan first. You start in plan mode. Read what you need, then write a plan: goal, files to change, behaviour, tests to add, risks, what you will NOT touch. Stop and wait for Will's "go". Small typo-level fixes (1 file, no behaviour change) may skip the plan.
2. Branch. Work only on a branch named `claude/<short-topic>` (`git switch -c claude/<topic>`). Never commit on `main` or `release`. A hook enforces this.
3. Build in small steps. Add or update tests together with the change.
4. Verify with the checks in section 4 and show the real output summary (pass/fail counts). Never claim "tests pass" without having run them in this session.
5. Commit on the work branch with a short imperative message (one commit per logical change). Never commit generated folders (`dist/`, `dist-web/`, `target/`).
6. Finish with a report: what changed (file list), what was verified, what was NOT verified, and what Will must do next (e.g. push, test on phone).
7. Stop there. Do not start the next task.

## 3. Things only Will does (you must never do, and never try to work around)

- `git push`, `git tag`, merging, force operations, deleting branches or history.
- `npm run bump` and any version edit (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`).
- Anything on GitHub: releases, workflow runs/approvals, secrets, settings, PR merge. Reading a CI run (`gh run view`) is fine.
- Editing `.github/**`, `SECURITY.md`, `CODE_SIGNING_POLICY.md`, `LICENSE`, `vercel.json`, lockfiles, signing keys, keystores, `.env*`, or `.claude/settings*` / `.claude/hooks/*`.
- Installing or upgrading dependencies (`npm install`, `cargo add`): propose it in the plan with the reason, name, and size; wait for approval.
- Network access from the app. The only allowed request is the version check against GitHub Releases. Nothing from a user's records is ever sent anywhere.
- If a command or edit is blocked by a rule or hook: STOP. Do not look for another way. Tell Will what you wanted and why.

## 4. Checks (mirror CI; run what applies to your change)

- Types: `npx tsc --noEmit`
- Unit tests: `npm test` (vitest)
- Rust core: `cargo test -p mybooksort-core`
- Builds: `npm run build` and `npm run build:web`, then `node scripts/check-web-build.mjs`
- Version consistency: `npm run check-version`
- If a test fails twice for the same reason: stop and report the failure. Never delete, skip, loosen or rewrite a test to make it pass unless Will agreed that the expected behaviour changed.
- Kotlin (`scripts/android/MainActivity.kt`) is compiled only in CI, and Android/iPhone behaviour cannot be tested here. Keep Kotlin changes minimal, and say clearly in the report that device testing is needed.

## 5. Architecture facts you must respect

- Import logic exists twice and must stay identical: Rust `core/src/lib.rs` (`plan_import`) and TS `src/library.ts` (`planImport`). Shared CSV fixtures are in `tests/fixtures` and are read by both test suites. Change both sides and the fixtures together, or change neither.
- i18n: every key must exist in both `src/locales/en.json` and `src/locales/ko.json` (`tests/i18n.test.ts` checks it). Never hard-code UI text. Korean text should be natural, not machine-literal.
- Storage formats are a promise to users. Never change the CSV format, the JSON full-backup format or the DB schema without Will's explicit approval. If approved: add a migration and a test that opens old data.
- Hidden-data tags are stored as ordinary tags and hidden in lists: `loc:<floor>/<bookcase>/<tier>-<cell>` (place hint) and `status:pinned` (pin). Use `isHiddenTag` (`src/pin.ts`) and `src/locTag.ts`. They stay visible in the book edit/view dialog, backups and CSV.
- Unknown author = blank or `N/A`, stored as `""`, shown as "저자 미상" (`author.unknown`). Duplicate key is title + author.
- Palette tokens live in `src/palettes/cappuccino.css` (light and dark). Use the CSS variables; do not add raw colours in components. `tests/palettes.test.ts` checks the variable set.
- Web mock storage and IndexedDB are in `src/api.ts` and `src/webdb.ts`. The desktop/APK path goes through Tauri commands into `core/`.

## 6. UI and CSS gotchas (these have caused bugs before)

- Global `input { width: 100% }` exists. Check inputs you add.
- A `display` rule overrides the `hidden` attribute. For elements that use `hidden`, add `.x[hidden] { display: none; }`.
- Set grid columns with `el.style`, not stylesheet-only, when the count is dynamic.
- Mobile breakpoint is 640px. Safe-area insets are variables (`--inset-*`); the iPhone PWA adds `--top-extra`. Check changes at about 390px wide and at 1000px.
- Use `dvh`, not `vh`, for full-height layouts.
- CSP is strict. No inline scripts, no remote assets, no new origins.

## 7. Style

- Match the existing code style. No formatting-only changes, no renaming, no reorganising files you were not asked to touch.
- Prefer small, boring, readable code. Comments explain why, not what.
- Do not add libraries to save a few lines.
- Do not leave debug output, `console.log`, TODOs without Will's approval, or commented-out code.

## 8. Reporting format (Korean, short)

- 한 일: 2-4 lines. 변경 파일: list. 검증: commands run with results. 미검증: what could not be tested. 다음: what Will should do.
- Ask at most 3 questions at a time.
