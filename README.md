# mybooksort

[![version](https://img.shields.io/github/v/release/williamEKim/mybook-sort?label=version)](https://github.com/williamEKim/mybook-sort/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/williamEKim/mybook-sort/ci.yml?branch=main&label=CI)](https://github.com/williamEKim/mybook-sort/actions/workflows/ci.yml)
[![security audit](https://img.shields.io/github/actions/workflow/status/williamEKim/mybook-sort/security.yml?branch=main&label=audit)](https://github.com/williamEKim/mybook-sort/actions/workflows/security.yml)
[![release](https://img.shields.io/badge/release-manual%20approval-blue)](SECURITY.md)
[![provenance](https://img.shields.io/badge/build-attested%20%2B%20SHA256-green)](SECURITY.md#verifying-a-download)
[![license](https://img.shields.io/github/license/williamEKim/mybook-sort)](LICENSE)

A small desktop app to keep a searchable record of your books and documents: physical books, e-books and e-docs. Everything is stored in a single file on your own computer. It runs on macOS, Windows and Linux.

- **Fields:** title, author, publisher, hashtags, short description, format (physical book / e-book / e-doc). Only title and author are required.
- **Search:** one box, filters as you type, highlights what matched and where. Typos, accents and Korean initial consonants (초성) are handled. See [Search](#search).
- **Safe delete:** "Delete" moves a record to the Trash (with Undo). "Delete forever" only works from the Trash.
- **Your data stays local:** no account, no cloud. The only network request is a version check against GitHub Releases (desktop: the updater; Android: a once-a-day lookup you can switch off in Settings). Nothing from your records is ever sent. (The browser version is served as static files from Vercel, which keeps ordinary request logs such as IP addresses; your records stay in your browser.)
- **English and Korean UI**, switchable in Settings. More languages are one file each ([Adding a language](#adding-a-language)).
- **CSV export and import** for backups and for moving data in from a spreadsheet.
- **Choose where the library lives** (Settings → Library folder).

## Install

Download the installer for your system from the [Releases](https://github.com/williamEKim/mybook-sort/releases) page:

| System | File |
|---|---|
| macOS (Apple Silicon or Intel) | `.dmg` |
| Windows | `.msi` or `-setup.exe` |
| Linux | `.AppImage`, `.deb` or `.rpm` |

### Android (APK)

Download `mybooksort-<version>-android-arm64.apk` from the release page and open it on the phone. Android asks to allow installing apps from this source (your browser or file manager); on Samsung phones, **Auto Blocker** can block this and has to be turned off in Settings first. The APK works on 64-bit ARM phones (nearly all current ones) and on Apple-silicon Android emulators.

On Android the app cannot install updates itself. With **Settings → Notify me about new versions** on (the default), it looks up the latest GitHub release once a day and shows a banner with a button to the release page; install the newer APK over the old one (same signing key, your records are kept). Only the version number is fetched, nothing is sent.

**Optional: automatic updates with [Obtainium](https://obtainium.imranr.dev/).** Obtainium is an open-source app that installs and updates apps straight from GitHub releases. Install it, tap **Add app**, paste `https://github.com/williamEKim/mybook-sort`, and install. It then tells you about each new release and updates the app in place. If you use it, you can turn the in-app notification off.

Records are stored only on the phone. Use **Settings → Export CSV** to back up or to move records to another device, and **Import CSV** on the other side.

### iPhone / iPad (web app)

There is no App Store app yet. The browser version works offline once installed:

1. Open <https://mybooksort.wkim.dev> in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, and open mybooksort from the new icon. Always use that icon: records saved in a Safari tab live in a different place than the Home Screen app and are not carried over.
3. Records are stored inside the browser on your phone. A browser can clear a site's data (low storage, removing the app icon), so use **Settings → Export CSV** now and then; the app reminds you after a week. **Import CSV** restores the file, and the same CSV works in the desktop and Android apps.

The page also works in desktop browsers and on Android (Chrome: menu → Install app). New versions install in the background and the app shows a **Reload** banner when one is ready.

### First launch (the app is not code-signed)

Signing requires paid developer accounts, so the first launch shows a warning. The app is open source and you can read or build it yourself.

- **macOS:** drag the app to Applications and open it. If macOS refuses, open **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. (On older macOS: right-click the app → Open → Open.) If macOS says the app is "damaged and can't be opened", run this once in Terminal, then open it again: `xattr -dr com.apple.quarantine /Applications/mybooksort.app`
- **Windows:** if SmartScreen says "Windows protected your PC", click **More info → Run anyway**.

After that it opens normally, and updates install from inside the app.

## Where is my data?

One file, `mybooksort.db` (SQLite), in the library folder. Default locations:

| System | Default folder |
|---|---|
| macOS | `~/Library/Application Support/dev.wkim.mybooksort/` |
| Windows | `%APPDATA%\dev.wkim.mybooksort\` |
| Linux | `~/.local/share/dev.wkim.mybooksort/` |

**Settings → Library folder → Change folder…** switches to another folder:

- If the new folder has no library yet, your current one is **copied** there. The old file is left in place, so nothing is lost.
- If the folder already contains a `mybooksort.db`, it is opened as it is and nothing is overwritten.

You can point it at a folder inside iCloud Drive, Dropbox, etc. to sync it yourself. Only use it on one device at a time, because the app does not merge concurrent edits. The chosen folder is remembered in a small `config.json` in the OS app-config folder. If that folder is unavailable at startup (for example an unplugged drive), the app opens the default library and shows a warning instead of failing.

Before a future version changes the database layout, the app saves a copy of your file next to it as `mybooksort.db.bak-v<N>`.

## Search

Plain words just work: every word has to match somewhere (title, author, tags, publisher or description). Title matches rank highest. Matches are highlighted in the results, with a "Matched in: …" line.

| You type | Meaning |
|---|---|
| `dune herbert` | all words must match |
| `"deep work"` | exact phrase |
| `-draft` | exclude records containing "draft" |
| `author:kim` | only in one field: `title:`, `author:`, `pub:`, `desc:` |
| `#philosophy` | tag starting with "philosophy" (click a tag chip to toggle the same thing) |
| `fmt:ebook` | format: `physical`, `ebook`, `edoc` |
| `ㅎㄱ` | Korean initial consonants, finds 한강 |
| `저자:한강`, `태그:소설` | Korean operator names also work |

Search ignores case and accents, and tolerates a typo in longer words (a single typo from 4 letters, two from 8). Words in quotes are always exact.

## CSV format

Export writes UTF-8 with a BOM (so Excel shows Korean correctly) and these columns: `title, author, publisher, tags, description, format`. Import accepts the same columns, in any order, with flexible header names (`Hashtag`, `Short-description`, `제목`, `저자`, ...). Rows without a title and author, and rows that duplicate an existing title + author, are skipped.

## Adding a language

1. Copy `src/locales/en.json` to `src/locales/<code>.json` (for example `ja.json`).
2. Translate the values, keep the keys and `{placeholders}` as they are, and set `"_name"` to the language's own name.
3. Run `npm test`. A test checks that every key and placeholder is present.

The language is picked up automatically and shows in Settings → Language. Missing keys fall back to English.

## Records and devices

Every record has a random id (`uid`) that never changes and is the same on every device; library files from v0.2.x are upgraded automatically on first start (a backup copy `mybooksort.db.bak-v1` is saved next to the library first). Moving records between devices is manual for now: export CSV on one, import on the other (records with the same title and author are skipped). The id is the groundwork for later, automatic sync.

## Appearance

Settings → Appearance has three choices, saved on this computer:

- **Color mode:** follow the system, light, or dark.
- **Text size:** small (the original size), medium, large.
- **Color palette:** shown only when more than one palette is installed. The default is Cappuccino.

### Adding a palette

1. Copy `src/palettes/cappuccino.css` to `src/palettes/<id>.css` and change the values (both the light and the dark block, every variable).
2. Register it in `src/palettes.ts` and add `"palette.<id>"` to every file in `src/locales/`.
3. Run `npm test`. It checks that the files, the registry and the translations agree, and that text stays readable (WCAG AA contrast).

The blue palette used up to v0.1.x is kept in `legacy/palettes/slate.css` and is not part of the app. Move it into `src/palettes/` and register it to bring it back.

## Icon

The icon is original artwork made only of plain shapes, with no third-party images, fonts or icon packs. Sources are in `assets/icon/`: `icon.svg` (app icon, used for the installers), `icon-light.svg` (light-background variant) and `icon-mark.svg` (transparent single-colour mark for tray icons, favicons and Android themed icons). It is covered by the MIT license like the rest of the project. After editing `icon.svg`, export a 1024×1024 `assets/icon/icon.png` and run `npm run icons` to regenerate everything in `src-tauri/icons/`.

## Development

Requirements: [Node.js](https://nodejs.org) LTS, [Rust](https://rustup.rs), and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS (on Linux: `libwebkit2gtk-4.1-dev` and friends).

```bash
npm install
npm run tauri dev        # run the app with hot reload
npm test                 # search + translation tests
cargo test -p mybooksort-core   # storage tests (no GUI libraries needed)
npm run tauri build      # local installer for your OS
```

`npm run dev` alone opens the UI in a normal browser with a throwaway localStorage backend. Folder switching, CSV and updates are disabled there.

Layout:

```
core/        Rust crate: SQLite storage, migrations, CSV, folder relocation (unit-tested)
src-tauri/   Tauri shell: commands, remembered library folder, updater wiring
src/         TypeScript UI: search engine (search.ts), i18n, locales/, main.ts
tests/       vitest tests for search and translations
```

Changing the database layout: append a new SQL string to `MIGRATIONS` in `core/src/lib.rs` (never edit an old one). Existing libraries are backed up and upgraded on next launch.

## Android build

CI builds a debug APK on every push (`scripts/android-build.sh debug`), and the release workflow builds a signed APK and attaches it to the draft release.

One-time setup for signing (the key must stay the same for every release, otherwise phones refuse to update; keep a backup of the `.jks` file somewhere safe and **never commit it**):

```bash
keytool -genkeypair -v -keystore mybooksort-release.jks -alias mybooksort \
  -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 mybooksort-release.jks      # macOS: base64 -i mybooksort-release.jks
```

Then add four repository secrets (Settings → Secrets and variables → Actions): `ANDROID_KEYSTORE_BASE64` (the base64 text), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`mybooksort`) and `ANDROID_KEY_PASSWORD` (the key password, the same as the keystore password unless you chose another). Without them the workflow still builds, but the APK stays unsigned and is not attached to the release.

Local build: install JDK 17, Android Studio (SDK and NDK), then `rustup target add aarch64-linux-android` and `npm run tauri -- android init`, and `npm run tauri -- android dev` with an emulator or a phone connected.

## Releasing and auto-update

Updates use the Tauri updater: the app checks `latest.json` on the newest **published** GitHub Release, verifies the download against a signing key, installs and restarts. One-time setup:

1. Generate a signing key (keep the private file secret, never commit it):
   ```bash
   npm run tauri signer generate -- -w ~/.tauri/mybooksort.key
   ```
2. Put the **public** key (the contents of `~/.tauri/mybooksort.key.pub`) into `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`.
3. In the GitHub repo, **Settings → Secrets and variables → Actions**, add `TAURI_SIGNING_PRIVATE_KEY` (the private key file's contents) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (the password you chose, possibly empty).
4. If your repository is not `williamEKim/mybook-sort`, fix the `endpoints` URL in `tauri.conf.json` too.

Then, for each release:

```bash
npm run bump -- 0.2.0                 # updates package.json, Cargo.toml, tauri.conf.json
git commit -am "v0.2.0" && git tag v0.2.0 && git push && git push --tags
```

The `release` workflow builds macOS (Apple Silicon and Intel), Windows and Linux installers and creates a **draft** release. The loose `.sig` files are packed into `signatures-<tag>.zip` (inside a `signature/` folder) to keep the asset list short; the updater reads the signatures from `latest.json`, so it does not need them. To tidy an older release, run the `pack-signatures` workflow by hand with the tag. When all jobs are green, open the draft and click **Publish**. Installed apps then offer the update. If you lose the signing key, installed apps can no longer verify new updates, and users would have to reinstall manually once.

Optional later: code signing and notarization (Apple Developer account for macOS, a certificate or a signing service for Windows) removes the first-launch warnings. `tauri-action` supports it through additional secrets.

## License

MIT
