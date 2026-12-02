# mybooksort v0.6.2

Draft release notes. Replace the date and fill in the download links when the release is tagged.

## New

- **Bookcase view.** Tapping a bookcase in the Places tab shows the bookcase itself: tiers stacked, each tier a row of cell blocks with the books standing inside. Tap a book to open it; tap the rest of a cell block to open the list window for that cell (filter, tick, move).
- **Android back button.** Back closes an open window, leaves selection mode, then returns from another tab to the library. At the library, press back twice (within two seconds) to exit; the app no longer closes on the first press.
- **Floors are preselected.** When there is one floor it is chosen for you in every place picker (book form, copies, move window). With several floors, the floor you used last is chosen. This is remembered on the device and is not part of a backup.

## Changed

- **The Places tab is always there**, also before any layout exists. **Edit layout** moved from Settings to that tab; with no layout yet it is the main button of an empty-state message.
- **Saving the layout no longer leaves the editor.** It stays on the same floor and tab and says "Layout saved." inside the window. The Cancel button is now Close (it still asks before discarding changes).
- **Messages ("saved", "moved to the Trash" and so on) appear in a banner at the top** instead of at the bottom, with Undo where there was Undo. Messages from inside a window, such as "3 books moved" in the list window, appear inside that window.
- The **Arrange** (drag and drop) button is hidden for now; the code is kept. Use Edit all or a cell's list to move books.

## Upgrade notes

- No schema or file format change.
- `scripts/android/MainActivity.kt` gains `exitApp()` for the second back press. It is compiled only in CI, so check the back button on a real phone with the first APK.
