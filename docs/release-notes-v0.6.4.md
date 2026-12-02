# mybooksort v0.6.4

Draft release notes. Replace the date and fill in the download links when the release is tagged.

## New

- **Cell menu.** In a bookcase window, tapping a cell block opens a small menu: **Open** (the list for that cell), **Sort** (default, title or author; remembered per cell, display only) and **Move all** (send every book of the cell to another cell, with Undo).
- **Forgiving search in Edit all.** The filter in the Places lists now uses the same search as the library: it ignores case and spacing ("해리포터" finds "해리 포터") and tolerates small typos, with the best matches first. The library search also ignores spacing now.
- **Menu button on phones.** `?` and Settings are grouped behind one menu button on narrow screens, so the search box is wider. Wider screens are unchanged.
- **Copy a prompt for an AI** (Settings → CSV). Paste it with photos of your shelves; the AI lists the books it reads, asks once how to classify them and where they stand, and returns a CSV for import. Optionally includes your bookshelf layout.
- **`#loc:` place tags in CSV.** A tag such as `#loc:1F/Living_room/3-1` puts the book on that shelf on import. Tags that cannot be matched are kept, not shown, and tried again later. The import message says how many were placed.

- **Pin a book.** A pin button on each card puts the book in a folding **Pinned** section above the list (open or closed is remembered) and out of the list below it. Pinned books are drawn darker in the Places tab. A pin is the tag `status:pinned`: it is not shown as a chip, works in search (`#status:pinned`), and travels with backups and CSV like any tag. Pinning counts as an edit, so the book moves up under "Relevance / recent".

## Changed

- **Messages on wide screens are a banner.** "Moved to the Trash … Undo" and the like now appear as a full-width banner under the top bar that pushes the list down instead of covering it, and disappear after a few seconds. On phones they stay in the top banner. Messages from inside a window still appear inside that window.
- **Unknown author.** The author may be blank, or `N/A`; both import and save as an unknown author (shown as "Unknown author" / "저자 미상"). Rows are skipped only when the title is missing. Records with the same title and an unknown author count as the same record when importing.

## Upgrade notes

- No schema change. The Rust core accepts a blank author (a CSV with blank authors that older versions skipped now imports).
- Place tags are plain tags starting with `loc:`; older versions show them as ordinary tags.
