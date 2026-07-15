# Android — Google Play Console image assets

Upload these under **Play Console ▸ your app ▸ Grow ▸ Store presence ▸ Main store
listing**. Text fields are in [release doc §6](../../releases/1.0.0.md).

## App icon — ✅ ready

| File | Spec | Status |
| --- | --- | --- |
| `app-icon/PlayStore-icon-512.png` | **512 × 512**, 32-bit PNG (alpha allowed), ≤ 1 MB | ✅ generated from `assets/icon.png` |

## Feature graphic — ⚠️ must design

| File (target) | Spec | Status |
| --- | --- | --- |
| `feature-graphic/feature-graphic-1024x500.png` | **1024 × 500**, PNG or JPEG, **no alpha/transparency** | ⚠️ **Required** to publish — not yet created |

The feature graphic is the banner shown at the top of the Play listing. It needs
real design (logo + tagline on the brand background `#0B0E14`), so it isn't
auto-generated here. Keep important content centered and away from the edges
(Play may overlay a play button / crop on some surfaces). Suggested tagline:
**"Private photo editor — everything on your device."**

## Screenshots

Rules: PNG or JPEG, min 320 px / max 3840 px on any side, aspect ratio between
1:1 and 2:1. Portrait 1080×1920 or 1080×2400 recommended.

| Folder | Device | Suggested size | Required? |
| --- | --- | --- | --- |
| `screenshots/phone/` | Phone | **1080 × 1920** (or 1080×2400) | ✅ **Required — minimum 2**, up to 8 |
| `screenshots/tablet-7-inch/` | 7" tablet | 1200 × 1920 | Optional — up to 8 (needed for the "designed for tablets" badge) |
| `screenshots/tablet-10-inch/` | 10" tablet | 1600 × 2560 | Optional — up to 8 |

Use the same sample photo across shots; see the shot list in the
[parent README](../README.md).

## Minimum to submit

- [x] App icon 512×512 (`app-icon/`)
- [ ] Feature graphic 1024×500 (`feature-graphic/`)
- [ ] ≥ 2 phone screenshots (`screenshots/phone/`)

## Not needed for this app

- Promo graphic (180×120) — deprecated, skip.
- TV banner / Wear / Auto assets — this app targets phones & tablets only.
