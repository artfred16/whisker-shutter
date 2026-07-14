# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# Releases

Every release of Whisker Shutter **must** add a `docs/releases/<version>.md`
entry (e.g. `docs/releases/1.1.0.md`) before it is submitted to the stores. Use
the `/release` skill (`.claude/skills/release/`), which copies
`docs/releases/TEMPLATE.md` and fills it in.

Each entry documents the app for that version and contains the exact **iOS
(App Store Connect)** and **Android (Google Play)** listing fields required to
publish, plus a changelog and pre-submission checklist. Keep `expo.version` in
`app.json` in sync with the entry's version.

The privacy policy lives at `docs/PRIVACY.md` and is mirrored to a public gist
used as the store "Privacy Policy URL":
https://gist.github.com/artfred16/4889a64a36a55753755fbed377264ce5
If you change `docs/PRIVACY.md`, re-push it with
`gh gist edit 4889a64a36a55753755fbed377264ce5 docs/PRIVACY.md`.

The app does all editing on-device and collects no data — so both stores'
privacy declarations are "no data collected". If any change adds an SDK,
analytics, network call, account, or new data flow, update `docs/PRIVACY.md`
(and the gist) and the release doc's privacy section **first**.
