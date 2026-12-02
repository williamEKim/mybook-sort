# mybooksort v0.6.6

(v0.6.5 was released for the web app only; this release includes it.)

Draft release notes. Replace the date and fill in the download links when the release is tagged.

## New

- **Copy from the read-only book view.** Tap a value (author, publisher, description, a place line, the heading) and a small **Copy** button appears inside the same box, at its side; tap the box again to hide it. Tags and the format have no copy button. Nothing appears while text is selected, so selecting by hand still works.
- **Settings messages are a banner.** "Prompt copied", export and import results and errors now show in a dark banner pinned to the top of the Settings window, with a check mark. Successes fade after a few seconds; errors stay until the next message.

## Changed

- **Book info view.** The heading reads "Book info: {title}" (the title is shown in a box; tapping it copies the title at once) and the separate title field is gone. The location now comes first: one line per copy, then the floor plan and the bookcase drawing. With several copies the lines are marked A, B, C…, the plan is shared and shows the same letters on the bookcases, and a floor tab appears when the copies are on different floors.
- **New icons.** A bookmark replaces the pin emoji (solid = pinned, outline = not pinned) and a map pin replaces the location emoji. They are drawn as SVG, so they look the same on every device and follow the colour theme.
- **Search box on narrow screens.** The placeholder never ends in a cut-off fragment: it shows the full tip when it fits, then "Search title, author, tags…", then as many whole words as fit followed by "…".

## Fixed

- **Tag row.** The row of tags above the list has a little more background below it, so books scrolling underneath no longer touch the chips.
- **Book info opens at the top.** On some phones the read-only view opened scrolled down to the last field; it now always starts at the top.
- **Places tab lists follow the filter.** "Open list" (not placed) and a cell's list now show only the books the Places tab is showing, so the format buttons (Physical book, …) and the search box apply to them too. A line in the window says which filter limits it. "Edit all" starts on the chosen format; its own filter can widen it.

## Upgrade notes

No data changes. Backups and CSV from earlier versions work as before.
