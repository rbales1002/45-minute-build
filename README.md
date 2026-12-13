# The 45-Minute Build

Personal training app (installable web app). Open on iPhone in Safari → Share → Add to Home Screen.

- Program lives in `data.js` (exercises, rep ranges, increments, starting estimates, runs, mobility).
- Logic and screens in `app.js`. Data is stored on the phone only (localStorage); use Settings → Export backup monthly.
- After changing any file, bump `VERSION` in `sw.js` so installed copies update.
