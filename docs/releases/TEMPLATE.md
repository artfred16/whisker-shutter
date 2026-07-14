# Whisker Shutter — Release X.Y.Z

<!--
Copy this file to docs/releases/<version>.md (e.g. 1.1.0.md) for every release.
Fill in every placeholder. Anything unchanged from the previous release can say
"unchanged from N.N.N". Keep the marketing version in sync with app.json.
-->

| | |
| --- | --- |
| **Marketing version** | `X.Y.Z` |
| **Release date** | YYYY-MM-DD |
| **Status** | 🟡 Draft |
| **EAS channel** | `production` |
| **Expo SDK** | 57 |

---

## 1. What's in this release

One-paragraph summary of the release.

### Changelog

- Added: …
- Changed: …
- Fixed: …

---

## 2. Build & submit commands

```bash
eas build --platform ios --profile production
eas build --platform android --profile production
eas submit --platform ios --latest
eas submit --platform android --latest
```

---

## 3. App configuration (from app.json)

| Field | Value | Notes |
| --- | --- | --- |
| App name | `Whisker Shutter` | |
| Version | `X.Y.Z` | must match `expo.version` |
| iOS bundle identifier | `com.whiskershutter.app` | never change after first release |
| Android package | `com.whiskershutter.app` | never change after first release |
| iOS build number / Android versionCode | auto (`eas.json` autoIncrement) | |

---

## 4. Privacy policy

- **Source of truth:** [docs/PRIVACY.md](../PRIVACY.md)
- **Public URL:** https://gist.github.com/artfred16/4889a64a36a55753755fbed377264ce5
- If PRIVACY.md changed this release, re-push the gist:
  `gh gist edit 4889a64a36a55753755fbed377264ce5 docs/PRIVACY.md`

---

## 5. iOS — App Store Connect fields

| Field | Value / limit | Status |
| --- | --- | --- |
| App name | `Whisker Shutter` (≤ 30) | |
| Subtitle | (≤ 30) | |
| Bundle ID | `com.whiskershutter.app` | |
| Promotional text | (≤ 170) | |
| Description | (≤ 4000) | |
| Keywords | (≤ 100 incl. commas) | |
| Support URL | `https://artfred16.github.io` | |
| **Privacy Policy URL** | https://gist.github.com/artfred16/4889a64a36a55753755fbed377264ce5 | |
| App icon | 1024×1024 PNG, no alpha | |
| Screenshots | 6.7" + 6.5" + 5.5" iPhone; 12.9" iPad | |
| App Privacy | Data Not Collected | |
| Age rating | 4+ | |
| Copyright | © YYYY Artfred P Dela Cruz | |
| "What's New" | release notes for this version | |

---

## 6. Android — Google Play Console fields

| Field | Value / limit | Status |
| --- | --- | --- |
| App name | `Whisker Shutter` (≤ 30) | |
| Short description | (≤ 80) | |
| Full description | (≤ 4000) | |
| App icon | 512×512 PNG | |
| Feature graphic | 1024×500 | |
| Phone screenshots | ≥ 2 | |
| Category | Photography | |
| Contact email | `artfred16delacruz@gmail.com` | |
| Contact website | `https://artfred16.github.io` | |
| **Privacy Policy URL** | https://gist.github.com/artfred16/4889a64a36a55753755fbed377264ce5 | |
| Content rating | IARC questionnaire | |
| Data safety | No data collected / shared | |
| Package name | `com.whiskershutter.app` | |
| Release notes | for this versionCode | |

---

## 7. Store privacy declarations

- **iOS App Privacy:** Data Not Collected.
- **Android Data safety:** No data collected or shared; privacy policy URL in §4.
- Re-confirm this still holds — if the release adds any SDK, analytics, network
  call, or account, this section and PRIVACY.md **must** be updated first.

---

## 8. Pre-submission checklist

- [ ] `expo.version` matches this file
- [ ] Screenshots / graphics updated if UI changed
- [ ] Privacy declarations still accurate (see §7)
- [ ] Production builds pass on both platforms
- [ ] "What's New" / release notes written
