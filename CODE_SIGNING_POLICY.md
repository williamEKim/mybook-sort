# Code signing policy

mybooksort is an open-source project (MIT) with one maintainer. This page states how its releases are built, who can approve them, and how code signing fits in.

## Current status

- **Android APK:** signed with the project's own release key (stored in GitHub encrypted secrets). The same key is used for every release, so updates install over older versions.
- **Update packages (desktop):** signed with the Tauri updater key; the app refuses updates that do not verify.
- **macOS and Windows installers:** **not yet code-signed.** The first launch shows an operating-system warning ([README](README.md#first-launch-the-app-is-not-code-signed-yet)).
- **All release files:** listed in `SHA256SUMS.txt` and covered by signed build provenance, so a download can be checked against this repository's release workflow ([SECURITY.md](SECURITY.md#verifying-a-download)).

## Plan for Windows signing

The project intends to apply for free code signing for open-source projects from the [SignPath Foundation](https://signpath.org/). Nothing on this page claims that signing is already in place. This page will be updated, and the required attribution added to the README, only after an application has been approved.

## What is signed

Only binaries built by the `release` workflow in this repository (`.github/workflows/release.yml`) from a version tag, from source in this public repository. No binaries are built locally and uploaded, and no third-party or proprietary code is signed. Dependencies are open-source packages pulled through npm and Cargo; their licenses are compatible with MIT.

## Build and release process

1. Changes reach `main` only through commits by the maintainer (or reviewed Dependabot pull requests); CI (`ci.yml`) and the dependency audit (`security.yml`) run on every push.
2. A release starts when a `vX.Y.Z` tag is pushed. Tags are protected by a repository ruleset (no deletion, no force-push).
3. The workflow then **waits for a manual approval** of the protected `release` environment. Nothing is built or signed until the maintainer approves that run.
4. The workflow builds the installers and the APK on GitHub-hosted runners, produces `SHA256SUMS.txt` and the build attestation, and creates a **draft** release.
5. The maintainer reviews the draft and publishes it.
6. GitHub Actions are pinned to commit SHAs and updated through Dependabot.

## Roles

The project has a single maintainer, who holds every role below.

| Role | Person |
|---|---|
| Committer and reviewer | [williamEKim](https://github.com/williamEKim) |
| Release approver (approves the `release` environment and signing requests) | [williamEKim](https://github.com/williamEKim) |

The maintainer's GitHub account uses two-factor authentication. If the project gains more maintainers, committers and approvers will be listed here, and signing approval will stay with a person other than the author of the change wherever possible.

## Privacy

mybooksort does not collect, transmit or sell personal data. Records stay on the device (SQLite on desktop and Android, the browser's IndexedDB in the web app). The only network request is a version check against GitHub Releases, which carries no record data and can be turned off on Android. Details: [README](README.md#mybooksort).

## Reporting a problem with a release

If you believe a release file is malicious or does not match its checksum or attestation, report it privately as described in [SECURITY.md](SECURITY.md). Do not run the file.
