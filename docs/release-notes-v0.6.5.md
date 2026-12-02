# mybooksort v0.6.5

Draft release notes. Replace the date and fill in the download links when the release is tagged.

## New

- **Copy from the read-only book view.** Tap a value (author, publisher, description, a place line, the heading) and a small **Copy** button appears just above it. A tag copies only the tapped tag. Nothing appears while text is selected, so selecting by hand still works.
- **Settings messages are a banner.** "Prompt copied", export and import results and errors now show in a dark banner pinned to the top of the Settings window, with a check mark. Successes fade after a few seconds; errors stay until the next message.

## Changed

- **Book info view.** The heading reads "Book info: {title}" (tap it to copy the title) and the separate title field is gone. The location now comes first: one line per copy, then the floor plan and the bookcase drawing. With several copies the lines are marked A, B, C…, the plan is shared and shows the same letters on the bookcases, and a floor tab appears when the copies are on different floors.
- **New icons.** A bookmark replaces the pin emoji (solid = pinned, outline = not pinned) and a map pin replaces the location emoji. They are drawn as SVG, so they look the same on every device and follow the colour theme.
- **Search box on narrow screens.** The placeholder never ends in a cut-off fragment: it shows the full tip when it fits, then "Search title, author, tags…", then as many whole words as fit followed by "…".

## Upgrade notes

No data changes. Backups and CSV from earlier versions work as before.
