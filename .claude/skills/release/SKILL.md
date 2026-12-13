---
name: release
description: >-
  Cut a release of Whisker Shutter and produce its store-submission docs. Bumps
  the version, then adds docs/releases/<version>.md documenting what shipped plus
  the exact iOS (App Store Connect) and Android (Google Play) listing fields
  needed to publish, and keeps the privacy policy + its gist in sync. Use when
  the user says "cut a release", "new release", "bump the version", "prepare for
  App Store / Play Store submission", "document this release", or "release notes".
---

# Release Whisker Shutter

Produce a complete, submission-ready release. Every release **must** leave behind
a `docs/releases/<version>.md` entry — this is a hard project rule (see
[AGENTS.md](../../../AGENTS.md)).

## Inputs to confirm first

1. **Target version** (e.g. `1.1.0`). If not given, read the current
   `expo.version` from [app.json](../../../app.json) and propose the next
   semver bump (patch for fixes, minor for features, major for breaking UX).
2. **What changed** since the last release — infer from `git log <last-tag>..HEAD`
   and the diff, then confirm the highlights with the user.

## Steps

1. **Bump the version.** Set `expo.version` in `app.json` to the target version.
   (Build numbers / versionCode auto-increment via `eas.json`; do not hand-edit.)

2. **Check publishing prerequisites.** Confirm `app.json` has BOTH
   `ios.bundleIdentifier` and `android.package`. If either is missing, the app
   cannot be built or submitted — flag it loudly and propose
   `com.whiskershutter.app` (must never change once shipped).

3. **Create the release doc.** Copy [TEMPLATE.md](../../../docs/releases/TEMPLATE.md)
   to `docs/releases/<version>.md` and fill in:
   - Section 1: summary + changelog (Added/Changed/Fixed) from the git history.
   - Sections 5–6: the iOS and Android store fields. Reuse values from the
     previous release doc; only edit what changed this version. Always write the
     per-version **"What's New" / release notes** text.
   - Section 8: work the checklist and tick what's done.
   - **Visual assets** live in `docs/promotion/` (see its README for exact sizes).
     Store icons are generated from `assets/icon.png`; if the UI changed this
     release, flag that screenshots in `docs/promotion/{ios,android}/screenshots/`
     need re-capturing. Screenshots/feature graphic are produced by a human.

4. **Keep privacy in sync.** If this release adds ANY SDK, analytics, network
   call, account, or new data flow, update [docs/PRIVACY.md](../../../docs/PRIVACY.md)
   FIRST, then re-push the gist:
   `gh gist edit 4889a64a36a55753755fbed377264ce5 docs/PRIVACY.md`
   and re-verify the "no data collected" declarations in the release doc (§7).
   If nothing about data handling changed, say so explicitly in §7.

5. **Preview build + GitHub release with the APK attached.** Every release
   gets an installable preview on its GitHub release page:
   ```bash
   eas build -p android --profile preview --non-interactive   # APK (eas.json → preview)
   eas build -p ios --profile preview-simulator --non-interactive  # optional: iOS simulator .app
   ```
   When the Android build finishes, download the APK from its `buildUrl`
   (`eas build:view <id> --json`) as `WhiskerShutter-<version>.apk`, then:
   ```bash
   gh release create v<version> WhiskerShutter-<version>.apk \
     --target <release branch> --title "Whisker Shutter <version>" \
     --notes-file <notes.md>
   ```
   Notes = the release doc's "What's New" + changelog highlights, plus the Expo
   build page link (for scanning a QR code to install) and a line saying the
   APK installs directly on Android (allow "install unknown apps"). Publishing a
   GitHub release is public, so confirm with the user first. Add the release URL
   to §2 of the release doc.

6. **Report.** Summarize: version bumped, path to the new release doc, any
   `⚠️`/`TODO`/`[…]` placeholders the user still must fill in before submitting
   (bundle ID, contact email, screenshots, copyright), and the build/submit
   commands.

## Reference facts

- **Publishing identity** (reuse for every release):
  - Developer: Artfred P Dela Cruz
  - Contact email: `artfred16delacruz@gmail.com`
  - Support / marketing URL: https://artfred16.github.io
  - Bundle ID / package: `com.whiskershutter.app` (set in `app.json`; never change)
  - Copyright: `© <year> Artfred P Dela Cruz`
  - EAS project: `@artfred16/whisker-shutter` (owner `artfred16`, projectId
    `61351709-48a4-4230-9d7a-e5f7a3c1d462`) —
    https://expo.dev/accounts/artfred16/projects/whisker-shutter
- Privacy policy source: `docs/PRIVACY.md`; public URL (both stores):
  https://gist.github.com/artfred16/4889a64a36a55753755fbed377264ce5
- The app is 100% on-device — no servers, accounts, analytics, ads, or network.
  Both stores' privacy forms are therefore the minimal "Data Not Collected" case.
  This is a load-bearing claim: never let it drift from what the code actually does.
- Expo SDK is pinned to 57 — read https://docs.expo.dev/versions/v57.0.0/ before
  touching any config or native code.

## Do NOT

- Do not submit builds or run `eas submit` yourself — the human does that.
- Do not invent contact emails, URLs, or a legal/developer name. Use the known
  values under "Reference facts"; for anything genuinely unknown (e.g. a support
  phone number), leave a `[…]` placeholder and list it in the report.
- Do not skip the release doc, even for a tiny patch.
