# iOS — App Store Connect image assets

Upload these under **App Store Connect ▸ your app ▸ (version) ▸ App Information /
Screenshots**. Text fields are in [release doc §5](../../releases/1.0.0.md).

## App icon — ✅ ready

| File | Spec | Status |
| --- | --- | --- |
| `app-icon/AppStore-icon-1024.png` | **1024 × 1024**, PNG, RGB, **no alpha / no transparency**, no rounded corners | ✅ generated from `assets/icon.png` |

> Apple applies the rounded-corner mask automatically — upload the square icon.
> Note: the 1024 icon is also embedded in the build via `app.json → icon`, so App
> Store Connect usually picks it up from the binary; this copy is the canonical
> upload/backup.

## Screenshots

Rules: PNG or JPEG, RGB, **no transparency**, no device frame required, portrait.
1–10 per size. Reuse the same sample photo across shots (see the shot list in the
[parent README](../README.md)).

| Folder | Device | Exact size (portrait) | Required? |
| --- | --- | --- | --- |
| `screenshots/6.9-inch/` | iPhone 16 Pro Max (6.9") | **1290 × 2796** | ✅ **Required** — this is the mandatory iPhone size |
| `screenshots/6.5-inch/` | iPhone 11 Pro Max / XS Max (6.5") | **1242 × 2688** | Optional — App Store auto-scales from 6.9" if omitted |
| `screenshots/ipad-13-inch/` | iPad Pro 13" (M4) | **2064 × 2752** | ✅ **Required** — `app.json` sets `ios.supportsTablet: true` |

> Because the app declares iPad support, App Store Connect **will not let you
> submit without iPad screenshots**. If you'd rather not ship iPad art, set
> `ios.supportsTablet: false` in `app.json` first (and rebuild).
>
> Alternate accepted sizes: 6.9" also accepts 1320×2868; iPad also accepts 12.9"
> at 2048×2732. Stick to one size per folder.

## App preview videos (optional)

Not required. If added: 15–30 s, same resolutions as the screenshots above,
`.mov`/`.mp4`. Put them alongside the screenshots if you make them.

## Minimum to submit

- [x] App icon 1024×1024 (`app-icon/`)
- [ ] ≥ 1 screenshot in `6.9-inch/`
- [ ] ≥ 1 screenshot in `ipad-13-inch/`
