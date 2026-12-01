# mybooksort v0.6.0: where is it

Draft release notes. Replace the date and fill in the download links when the release is tagged.

## New

- **Library layout.** Settings → Edit library layout… draws floors and bookcases and defines bookcase types (tiers and cells). Saved only when you press Save.
- **Locations.** Every book can record floor → bookcase → cell and a note. A new book starts at the place used last.
- **Where is it.** Tap a book for read-only details with its floor plan: the bookcase is emphasised, a label names the cell, and a small bookcase drawing marks it.
- **Places tab** with floors, bookcases, tiers and cells; collapsible bookcases with counts; "N more" opens a list to filter, select and move books; **Arrange** mode with drag and drop (touch: press and hold) and Undo.
- **Search:** `loc:` (also `위치:`, `place:`) and `loc:none`.
- **Librarian mode** (Settings): several copies per book, each with its own place and note.
- **Full backup (JSON):** export and import of everything, including the layout. Import can add what is missing or replace the whole library.
- Floor-plan editor: works with touch (horizontal pan, quick Rotate/Remove bar), default 12 columns.

## Changed

- The library file is upgraded to schema v3 on first start; a copy `mybooksort.db.bak-v2` is saved first. Every existing book gets one unplaced copy.
- The browser database (IndexedDB) moves to version 2 with the same structure.
- Main list: wider screens show the cards in a grid.
- CSV is unchanged: still the six book columns, still backward compatible. It carries no copies or places; use the full backup for those.

## Upgrade notes

- **Do not downgrade** after opening a v0.6.0 library with an older app: older versions refuse a newer schema.
- `Cargo.lock` changes because `serde_json` is now a regular dependency of the core crate.
- Android: the file bridge now picks `application/json` for `.json` names (`scripts/android/MainActivity.kt`).

## Verified and not verified

- Rust core 41 tests, TypeScript 170 tests, `tsc`, `cargo check` (desktop), production web build, and browser runs of the mock (`npm run dev`) and IndexedDB (`?idb=1`) flows: layout editing, placing, librarian copies, `loc:` search, drag and drop with mouse, long press with synthetic touch events, full backup export and merge import.
- **Not run:** the Android build (`cfg(mobile)` code paths and Kotlin are compiled only in CI), real-phone touch drag, the Tauri desktop app end to end, full-backup *replace* import in a browser run.

## Known gaps

- Moving a copy from the "N more" list or the Places tab moves one copy; "Undo" exists for drag and drop only.
- Overlapping bookcases on a floor are flagged but allowed.
- CSV does not carry copies or places (by design).
