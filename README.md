# mybooksort

[![version](https://img.shields.io/github/v/release/williamEKim/mybook-sort?label=version)](https://github.com/williamEKim/mybook-sort/releases)
[![downloads](https://img.shields.io/github/downloads/williamEKim/mybook-sort/total?label=downloads)](https://github.com/williamEKim/mybook-sort/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/williamEKim/mybook-sort/ci.yml?branch=main&label=CI)](https://github.com/williamEKim/mybook-sort/actions/workflows/ci.yml)
[![security audit](https://img.shields.io/github/actions/workflow/status/williamEKim/mybook-sort/security.yml?branch=main&label=audit)](https://github.com/williamEKim/mybook-sort/actions/workflows/security.yml)
[![release](https://img.shields.io/badge/release-manual%20approval-blue)](SECURITY.md)
[![provenance](https://img.shields.io/badge/build-attested%20%2B%20SHA256-green)](SECURITY.md#verifying-a-download)
[![install](https://img.shields.io/badge/install-installmybooksort.wkim.dev-brightgreen)](https://installmybooksort.wkim.dev)
[![license](https://img.shields.io/github/license/williamEKim/mybook-sort)](LICENSE)

A small app to keep a searchable record of your books and documents: physical books, e-books and e-docs. Everything is stored on your own device, with no account and no cloud. It runs on macOS, Windows, Linux and Android, and as a web app (offline-capable) on iPhone, iPad and any browser.

**Easiest way to install: <https://installmybooksort.wkim.dev>**. The page detects your device and links the newest release. No GitHub knowledge needed.

- **Fields:** title, author, publisher, hashtags, short description, format (physical book / e-book / e-doc). Only the title is required; a blank author (or `N/A`) is kept as an unknown author.
- **Search:** one box, filters as you type, highlights what matched and where. Typos, accents and Korean initial consonants (초성) are handled. See [Search](#search).
- **Pin:** **Pin** in a card's ⋮ menu puts a book in a folding **Pinned** section above the list; pinned books are drawn darker in the Places tab. A pin is the hidden tag `status:pinned`, so it travels with backups and CSV.
- **Grid or list:** books show as covers in a grid by default; the toggle next to the sort menu switches to a list. The choice is remembered on this device only (not in backups).
- **Select several at once:** **Select** (next to the search box) shows a checkbox on every record. **Select all** picks every record the current search and filters show, not only the ones on screen. Then move them to the Trash, or export only those records as CSV. See [Selecting records](#selecting-records).
- **Safe delete:** "Delete" moves records to the Trash (with Undo). "Delete forever" only works from the Trash.
- **Your data stays local:** the only network request is a version check against GitHub Releases (desktop: the updater; Android: a once-a-day lookup you can switch off in Settings). Nothing from your records is ever sent. The browser version is served as static files from Vercel, which keeps ordinary request logs such as IP addresses; your records stay in your browser.
- **English and Korean UI**, switchable in Settings. More languages are one file each ([Adding a language](#adding-a-language)).
- **Where is it:** draw your floors and bookcases, give every bookcase a type (tiers and cells), and record where each book stands. Tap a book to see its floor plan with the bookcase and cell marked, or open the **Places** tab. See [Locations](#locations).
- **Full backup (JSON)** keeps everything: records, Trash, copies, bookcase layouts and where each book stands. **CSV export and import** is the plain book list for spreadsheets. Both work for backups and for moving data between devices. On Android, export opens the share sheet (KakaoTalk, Gmail, Drive, ...) or saves to Downloads. See [Backups](#backups).
- **Choose where the library lives** on desktop (Settings → Library folder).

## Install

The [install page](https://installmybooksort.wkim.dev) picks the right file for you. Or download by hand from the [Releases](https://github.com/williamEKim/mybook-sort/releases) page:

| System | File |
|---|---|
| macOS (Apple Silicon or Intel) | `.dmg` |
| Windows | `.msi` or `-setup.exe` |
| Linux | `.AppImage`, `.deb` or `.rpm` |
| Android | `-android-arm64.apk` |
| iPhone / iPad | no download: use the [web app](#iphone--ipad-web-app) |

Every release lists `SHA256SUMS.txt`; see [SECURITY.md](SECURITY.md#verifying-a-download) to check a download.

### Android (APK)

Download `mybooksort-<version>-android-arm64.apk` and open it on the phone. Android asks to allow installing apps from this source (your browser or file manager); on Samsung phones, **Auto Blocker** can block this and has to be turned off in Settings first. The APK works on 64-bit ARM phones (nearly all current ones) and on Apple-silicon Android emulators.

On Android the app cannot install updates itself. With **Settings → Notify me about new versions** on (the default), it looks up the latest GitHub release once a day and shows a banner with a button to the release page; install the newer APK over the old one (same signing key, your records are kept). Only the version number is fetched, nothing is sent.

**Optional: automatic updates with [Obtainium](https://obtainium.imranr.dev/).** Obtainium is an open-source app that installs and updates apps straight from GitHub releases. Install it, tap **Add app**, paste `https://github.com/williamEKim/mybook-sort`, and install. If you use it, you can turn the in-app notification off.

Records are stored only on the phone. **Settings → CSV** opens **Export CSV…** (the share sheet), **Save CSV to device** (saves the file to Downloads) and **Import CSV…**, which reads the file on the other side. The back button closes an open window and returns to the library; press it twice to exit the app.

### iPhone / iPad (web app)

There is no App Store app. The browser version installs to the Home Screen and then works offline.

1. Open <https://mybooksort.wkim.dev> in **Safari**. (Other iOS browsers can do it too, but Safari is the one this guide describes.)
2. Tap **Share** (the square with an arrow), scroll down and tap **Add to Home Screen**, then **Add**.
3. **Close Safari and open mybooksort from the new Home Screen icon**, and use that icon from now on.

> **Important: the Safari tab and the Home Screen app keep separate data.** iOS stores a website's data separately for the Safari tab and for the installed Home Screen app. If you add records in a Safari tab and then open the Home Screen icon, the icon starts empty. Nothing is lost; the records are still in the Safari tab. To move them, use **Settings → CSV → Export CSV** in one and **Import CSV** in the other. Easiest: install the Home Screen app first, and only ever use that.

Records live inside the browser on your phone. iOS can clear a site's data (low storage, removing the icon, or about a week of not opening a Safari-tab site), so use **Settings → Full backup** (or **CSV**) now and then; the app reminds you after a week. The same CSV works in the desktop and Android apps. New versions install in the background and the app shows a **Reload** banner when one is ready.

The web app also works in desktop browsers and on Android (Chrome: menu → Install app).

### First launch (the app is not code-signed yet)

Signing needs a paid certificate or a signing service, so the first launch of the macOS and Windows apps shows a warning. The app is open source, and you can check the download against `SHA256SUMS.txt` and the build attestation first ([how](SECURITY.md#verifying-a-download)). Signing plans are in [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).

- **macOS:** drag the app to Applications and open it. If macOS refuses, open **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. (On older macOS: right-click the app → Open → Open.) If macOS says the app is "damaged and can't be opened", run this once in Terminal, then open it again: `xattr -dr com.apple.quarantine /Applications/mybooksort.app`
- **Windows:** if SmartScreen says "Windows protected your PC", click **More info → Run anyway**.

After that it opens normally, and updates install from inside the app.

## Selecting records

1. Tap **Select**. Every record gets a checkbox; tap a record to tick it.
2. **Select all** (then **Deselect all**) ticks every record that matches the current search and filters. Changing the search or filter drops anything that is no longer shown from the selection, so an action only ever touches what you can see.
3. Use **Export selected** (CSV of only the selected records; the file is named `mybooksort-selection.csv`) or **Move to Trash** (with Undo). In the Trash view the actions are **Restore** and **Delete forever**.
4. **Done** (or Esc) leaves selection mode.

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

Plain words just work: every word has to match somewhere (title, author, tags, publisher or description). Title matches rank highest. Matches are highlighted in the results.

| You type | Meaning |
|---|---|
| `dune herbert` | all words must match |
| `"deep work"` | exact phrase |
| `-draft` | exclude records containing "draft" |
| `author:kim` | only in one field: `title:`, `author:`, `pub:`, `desc:` |
| `#philosophy` | tag starting with "philosophy" (click a tag chip to toggle the same thing) |
| `fmt:ebook` | format: `physical`, `ebook`, `edoc` |
| `loc:1F`, `loc:"1F study"` | where it stands: floor, bookcase, tier (`3단`), cell or note, matched at word starts (`위치:`, `place:` also work) |
| `loc:none` / `-loc:none` | books that have no place yet / only books that have one |
| `ㅎㄱ` | Korean initial consonants, finds 한강 |
| `저자:한강`, `태그:소설` | Korean operator names also work |

Search ignores case, accents and spacing ("해리포터" finds "해리 포터"), and tolerates a typo in longer words (a single typo from 4 letters, two from 8). Words in quotes are always exact. **Edit all** in the Places tab filters with the same search; the best matches come first.

## Locations

In the **Places** tab, **Edit layout** opens the layout editor (the tab is there before you have a layout; it then offers to create one). Nothing changes until you press Save. Saving keeps you in the editor, on the same floor, and says so inside the window; **Close** leaves it (and asks first if there are unsaved changes).

- **Bookcase types:** a type is the shape of one kind of bookcase: tiers (shelves) and the cells on each tier. Type `3,2,3` in "Quick layout" for three tiers with 3, 2 and 3 cells from the top, or add and remove tiers and cells one by one. Tier numbers count from the bottom shelf (or the top, your choice); cell numbers count from the left.
- **Floors:** draw each floor as a grid. Add bookcases, drag them, resize by the corner, rotate, and choose a type for each. On a phone, tap a bookcase for the small Rotate and Remove bar. 12 columns is the default because it fits a phone comfortably.
- **Placing a book:** the book form has Location (floor → bookcase → cell) and a note. A new book starts at the place you used last.
- **Where is it:** tap a book to open its read-only details with the floor plan underneath: the bookcase is dark, a label above it names the cell, and a small drawing of the bookcase marks the cell. **Edit** switches the same window to editing.
- **Places tab:** at the top a read-only floor plan with the number of books in each bookcase (with several floors, switch floor above the plan). Tap a bookcase to see it as furniture: tiers stacked, each tier a row of cell blocks with the books inside; tap a book to open it, or the rest of a cell block for a small menu: **Open** (that cell's list), **Sort** (by title or author, remembered per cell; it only changes how the cell is shown) and **Move all** (send every book of the cell to another cell, with Undo). Below the plan, the books of the current search by floor, bookcase, tier and cell. Big bookcases start closed, and a cell shows at most two lines of books, then "N more", which opens a list where you can filter, tick books and move them to another cell or clear their place. **Edit all** opens the same list for every book, with filters for format and place. In every place picker the only floor is preselected, otherwise the floor you used last. (The drag-and-drop **Arrange** mode is switched off for now.)
- **Librarian mode** (Settings): a book can have several copies, each with its own place and note. Switching it off keeps every copy; the book form then edits only the first one.

Deleting a bookcase type, a floor or a cell asks first when books stand there. If a saved layout no longer contains a place, the books there lose that place (you are told how many).

## Backups

- **Full backup (JSON):** Settings → **Full backup → Export full backup…** writes `mybooksort-backup.json` with every record (also those in the Trash), all copies and places, the bookcase types, the floors and the librarian-mode setting. **Import full backup…** asks how to apply it: *Add what is missing* never changes or removes anything you have; *Replace everything* makes the library exactly the file (the desktop app keeps the old library file next to it as `.bak-import`; in the browser and on a phone this cannot be undone, so it asks twice). Records are matched by their `uid`.
- **CSV:** the plain book list below. It carries no copies and no places, and an older CSV imports as before; every imported book starts with one unplaced copy. To move places between devices, use the full backup.

## CSV format

Export writes UTF-8 with a BOM (so Excel shows Korean correctly) and these columns: `title, author, publisher, tags, description, format`. Import accepts the same columns, in any order, with flexible header names (`Hashtag`, `Short-description`, `제목`, `저자`, ...). Rows without a title, and rows that duplicate an existing title + author, are skipped. A blank author or `N/A` imports as an unknown author.

**Place tags.** A tag of the form `#loc:<floor>/<bookcase>/<tier>-<cell>` (for example `#loc:1F/Living_room/3-1`) puts the book on that shelf when it is imported: floor and bookcase are the names in your layout with spaces written as `_` (an unnamed bookcase is `case1`, `case2`, ...), tier and cell are the numbers shown in the app. A tag that matches is applied and removed. A tag that does not match is kept (and not shown) and is tried again after later changes, for example once the layout exists. The import message says how many books were placed and how many tags could not be matched.

**Making a CSV from photos.** **Settings → CSV → Copy prompt for an AI** copies a prompt for an AI chat. Paste it together with photos of your shelves: the AI lists the books it reads, asks once how to classify them and where they stand (it can include your bookshelf layout so it can write `#loc:` tags), and returns a CSV you import here.

## Adding a language

1. Copy `src/locales/en.json` to `src/locales/<code>.json` (for example `ja.json`).
2. Translate the values, keep the keys and `{placeholders}` as they are, and set `"_name"` to the language's own name.
3. Run `npm test`. A test checks that every key and placeholder is present.

The language is picked up automatically and shows in Settings → Language. Missing keys fall back to English.

## Records and devices

Every record has a random id (`uid`) that never changes and is the same on every device; library files from v0.2.x are upgraded automatically on first start (a backup copy `mybooksort.db.bak-v1` is saved next to the library first). Moving records between devices is manual for now: use a [full backup](#backups) (books, places and layouts) or export CSV (books only) on one device and import on the other (CSV skips records with the same title and author; a full backup matches by `uid`). The id is the groundwork for later, automatic sync.

## Appearance

Settings → Appearance has three choices, saved on this computer:

- **Color mode:** follow the system, light, or dark.
- **Text size:** small (the original size), medium, large.
- **Color palette:** shown only when more than one palette is installed. The default is Plum.

### Adding a palette

1. Copy `src/palettes/plum.css` to `src/palettes/<id>.css` and change the values (both the light and the dark block, every variable).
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

`npm run dev` alone opens the UI in a normal browser with a throwaway localStorage backend and a sample library layout (two bookcase types, floors 1F and 2F, three placed books and one unplaced). Folder switching, CSV, full backup and updates are disabled there; add `?idb=1` to use the real browser storage (IndexedDB), where full backup works too. The editors also run alone at `/dev/floorplan.html` and `/dev/bookcase.html`.

Layout:

```
core/        Rust crate: SQLite storage, migrations, CSV, copies and places, full backup, folder relocation (unit-tested)
src-tauri/   Tauri shell: commands, remembered library folder, updater wiring
src/         TypeScript UI: search engine (search.ts), i18n, locales/, main.ts (assembles the screen; features are split into their own modules); floorplan/ and bookcase/ (the two editors), places.ts, where*.ts, placeList.ts, planOverview.ts, lastFloor.ts, copyEditor.ts, pvDrag.ts (locations); backNav.ts (Android back button); cellSort.ts, moveAll.ts (bookcase window); locTag.ts, llmPrompt.ts (place tags and the AI prompt); backupfile.ts and webdb.ts (full backup, browser storage)
site/        static install page (installmybooksort.wkim.dev)
scripts/     bump, Android build + native share bridge (scripts/android/), checksums
tests/       vitest tests for search, translations, editors, places and the backup file (shared fixture in tests/fixtures/, also read by the Rust tests), plus happy-dom tests of the screens (DOM)
```

Maintainer notes (module map, split rules, test harness, CSS decisions): [docs/maintainers.md](docs/maintainers.md)

The library is schema v3: `books`, `copies` (every book always has at least one; a copy's place is the pair bookcase id + cell id), `templates` and `floors` (layout documents as JSON) and `settings`. The backup file format (`"format": "mybooksort-backup"`, version 1) is written and read by both `core/src/backup.rs` and `src/backupfile.ts`; change them together and keep `tests/fixtures/backup-v1.json` passing in both.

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
git commit -am "v0.2.0" && git push   # then wait for the CI checks on main to go green
git tag v0.2.0 && git push origin v0.2.0
```

Pushing the tag starts the `release` and `web-release` workflows. Both wait for a manual **Review deployments** approval of the `release` environment (GitHub → Actions → the run). Tags are protected by a repository ruleset (no deletion, no force-push). The `release` workflow builds macOS (Apple Silicon and Intel), Windows and Linux installers and creates a **draft** release. The loose `.sig` files are packed into `signatures-<tag>.zip` (inside a `signature/` folder) to keep the asset list short; the updater reads the signatures from `latest.json`, so it does not need them. To tidy an older release, run the `pack-signatures` workflow by hand with the tag. When all jobs are green, open the draft and click **Publish**. Installed apps then offer the update. If you lose the signing key, installed apps can no longer verify new updates, and users would have to reinstall manually once.

After the installers and the APK are built, a final job attaches `SHA256SUMS.txt` and signed build provenance (`gh attestation verify`) to the draft release.

Code signing (Apple Developer ID and notarization for macOS, a signing service for Windows) would remove the first-launch warnings. The plan and the rules around it are in [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).

## Install page

`site/` is a static page (no build step) deployed as its own Vercel project with **Root Directory** set to `site`. It reads the newest release from the GitHub API in the visitor's browser, links only to assets under this repository's release download URL, and caches the answer for 10 minutes.

## License

MIT

The UI font is a subset of [Pretendard](https://github.com/orioncactus/pretendard) by Kil Hyung-jin, under the SIL Open Font License 1.1 (see `NOTICE`).