# Release checklist

This list follows the steps in [README → Releasing and auto-update](../README.md#releasing-and-auto-update)
and [docs/web-deploy.md](web-deploy.md). It does not replace them; where they differ, see the notes at the end.
Replace `X.Y.Z` with the new version. Release notes go in `docs/release-notes-vX.Y.Z.md`.

## Before the release

- [x] `main` is up to date and every change for this release is merged.
- [x] The `ci` workflow is green on the latest `main` commit (jobs `frontend`, `core`, `shell`, `android`).
- [x] `git status` is clean (no stray or untracked files that belong in the release).
- [x] Local checks pass:
  - [x] `npm run typecheck`
  - [x] `npm test`
  - [x] `cargo test -p mybooksort-core`
  - [x] `npm run build`
  - [x] `npm run build:web`, then `node scripts/check-web-build.mjs`
- [x] `npm run check-version` passes (package.json, src-tauri/tauri.conf.json, src-tauri/Cargo.toml agree).
- [x] Bundle size: look at the `npm run build:web` output and `dist-web/` for an unexpected jump. The repository has no size limit or script for this; it is a manual look.
- [x] Offline: on the Vercel preview of the release commit, add a record, switch to airplane mode and reopen
      (the iPhone steps in [docs/web-deploy.md](web-deploy.md#checking-a-deployment-on-an-iphone)).
- [x] Release notes `docs/release-notes-vX.Y.Z.md` are written and reviewed.

## Release (Will only)

- [x] `npm run bump -- X.Y.Z` (updates package.json, src-tauri/Cargo.toml, src-tauri/tauri.conf.json).
- [x] `Cargo.lock` shows the new `mybooksort` version too (earlier bump commits included it; the bump script does not change it).
- [x] `npm run check-version` passes.
- [x] Commit, push to `main`, and wait for the `ci` checks to go green.
- [x] `git tag vX.Y.Z && git push origin vX.Y.Z`. This starts the `release` and `web-release` workflows.
- [x] Approve the `release` Environment (GitHub → Actions → the run → **Review deployments**) for both workflows.
- [x] **The web version deploys as soon as the `release` Environment is approved for `web-release`; it does not wait for Publish.** `web-release` moves the `release` branch to the tag and Vercel deploys https://mybooksort.wkim.dev.
- [x] Wait until all jobs of `release` are green (`release`, `android`, `signatures`, `checksums`).
- [x] Open the draft release, paste the release notes, fill in the date.
- [x] Check the draft lists the installers, the APK, `signatures-vX.Y.Z.zip` and `SHA256SUMS.txt`.
- [x] Click **Publish**. Installed desktop apps offer the update only after this (they read `latest.json` from the latest published release).

## After the release

- [ ] Web app: open https://mybooksort.wkim.dev with the previous version installed; the banner "A new version is ready." with **Reload** appears, and after Reload the new version runs (service worker updated).
- [ ] Web app: reopen in airplane mode; it still opens.
- [ ] Android: install the new APK over the old one; records are kept and the app starts. *(Device test.)*
- [ ] Desktop: an installed app offers the update and restarts into the new version; a fresh install also starts. *(Device test.)*
- [ ] The install page https://installmybooksort.wkim.dev links the new release.
- [ ] Replace the README and install page screenshots if the UI changed.
- [ ] Post the announcement (for 0.7.0: announce as a beta for feedback, per `docs/ROADMAP.md`).

## 0.7.0 only

- [x] `assets/fonts-src/` (the original Pretendard files) is not committed: it shows as untracked in `git status` and is not in `git ls-files`. It is not in `.gitignore`, so check before every commit.
- [x] `dist-web/` contains the font (`assets/PretendardSubset-*.woff2`) and `fonts/LICENSE-Pretendard.txt`, and `dist-web/sw.js` precaches both (checked on 2026-12-05 with `npm run build:web`).
- [x] `NOTICE` includes the Pretendard entry (SIL Open Font License 1.1).
- [x] Tutorial: on a new, empty install it opens by itself; with existing records it does not, and **Search tips → Show tutorial** opens it.
- [x] Empty library: **Import sample data** adds the sample books tagged `sample`.

## Where README and docs/web-deploy.md differ

1. README says to push the bump commit and wait for CI on `main` before tagging; web-deploy.md says "commit, push, then tag" without the wait. README is the safer order and this list follows it.
2. web-deploy.md does not mention the `release` Environment approval; README and `.github/workflows/web-release.yml` do. README is correct.
3. The bump script prints `git push --tags`; README uses `git push origin vX.Y.Z`. This list follows README (pushes only the new tag).
4. README's `git commit -am` does not mention `Cargo.lock`, but earlier bump commits (for example `v0.6.6: bumped version & cargo`) changed it. This list adds a check for it.

Not verified: that the tag `v0.6.6` exists (listing tags is blocked for Claude Code), and anything that needs GitHub, Vercel or a device.
