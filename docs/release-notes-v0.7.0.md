# mybooksort v0.7.0

Draft release notes. Replace the date and fill in the download links when the release is tagged.

## New

- **Getting started tutorial.** Four short steps (add a book, search and tags, where each book is, import and back up); it opens by itself for a new, empty library and any time from **Search tips → Show tutorial**.
- **Empty library screen.** An empty library shows an icon, an **Add a book** button and **Import sample data**; sample books are tagged `sample`, so you can find and delete them together later.
- **New UI font.** The app now ships its own Pretendard font, so text looks the same on every device and works offline.

## Changed

- **Refreshed look.** Rounded corners that fit inside each other, softer translucent borders, a raised surface for dialogs and popups (clearer in dark mode), and one set of line icons in place of text symbols.
- **Tag row on phones.** The scrolling tag row fades out at its edges.
- **Tutorial layout.** Close is an icon at the top right; Back and Next sit together at the bottom right, on one row with the "Show this next time" checkbox, which stays unchecked until you check it.
- **Selection bar and checkboxes.** In selection mode the select-all checkbox is on the left and **Done** on the right; all checkboxes share one style that follows the colour theme.
- **Book info view.** The dialog body fits the visible screen height on phones (also when the browser bar shows or hides), and no focus outline is drawn around the body any more.

## Internal changes

- Tests for the tutorial setting and the sample books (one fixture shared by the Rust and TypeScript imports), and a script that makes the font subset (`scripts/make-font-subset.sh`).

## Font license

Pretendard is © 2021 Kil Hyung-jin and licensed under the SIL Open Font License 1.1. The app ships a subset of it; see `NOTICE`, and the license text is included in builds as `/fonts/LICENSE-Pretendard.txt`.

## Known limitations

- Rare Hangul syllables outside KS X 1001 are not in the font subset and are shown in a fallback font.
- Searching `#sample` matches tags that start with "sample" (for example `samples`), so check the list before deleting sample books by that tag.

## Upgrade notes

- No data changes. The database, CSV and full backup (JSON) formats are the same, so backups and CSV from earlier versions work as before.
- The tutorial choice is a new setting kept on this device only (`mybooksort.tutorial`), not in backups. If you already have records, the tutorial does not open by itself; open it from **Search tips**.
- Web app: the first update downloads the font once (about 317 KB) and keeps it for offline use.
