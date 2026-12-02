# mybooksort v0.6.3

Draft release notes. Replace the date and fill in the download links when the release is tagged.

## Fixed

- **Android back button (APK).** In v0.6.2 the back button still sent the app back to the screen it was opened from. The app now handles the button itself: back closes an open window, leaves selection mode, then returns from another tab to the library; at the library, press back twice (within two seconds) to exit. The web app keeps its own history-based handling.
- The bookcase window shows about six books per cell and the rest behind an underlined **Show N more** link.

## Upgrade notes

- No schema or file format change.
- `scripts/android/MainActivity.kt` now owns the back callback (and `exitApp()` is gone). It is compiled only in CI, so check the back button on a real phone with the first APK.
