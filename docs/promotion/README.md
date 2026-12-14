# Store promotion assets — Whisker Shutter

Everything the App Store and Play Store ask you to upload, organized so you can
drag each folder straight into the store console. Text fields (name, description,
keywords) live in the release doc — see
[docs/releases/1.0.0.md](../releases/1.0.0.md) §5 (iOS) and §6 (Android). This
folder is only the **images/graphics**.

```
docs/promotion/
├── ios/                     App Store Connect assets  → see ios/README.md
│   ├── app-icon/            AppStore-icon-1024.png     ✅ generated
│   └── screenshots/{6.9-inch, 6.5-inch, ipad-13-inch}/
└── android/                 Google Play assets         → see android/README.md
    ├── app-icon/            PlayStore-icon-512.png     ✅ generated
    ├── feature-graphic/     1024×500 — ⚠️ to design
    └── screenshots/{phone, tablet-7-inch, tablet-10-inch}/
```

## Status

| Asset | iOS | Android |
| --- | --- | --- |
| Store icon | ✅ `AppStore-icon-1024.png` (1024², no alpha) | ✅ `PlayStore-icon-512.png` (512²) |
| Feature graphic | n/a | ✅ generated (1024×500) |
| Phone screenshots | ✅ 6 generated (6.9") | ✅ 6 generated (1080×2400) |
| Tablet screenshots | ✅ iPad 13" ×6 generated | — |

The two store icons were generated from `assets/icon.png` and are ready to
upload. Screenshots and the Android feature graphic still need to be produced.

## Recommended screenshot shot list

Whisker Shutter has one screen per tool. Capture a curated set (5–8) that shows
the range, using the **same attractive sample photo** across all shots for a
consistent look:

| # | Screen | Suggested caption |
| --- | --- | --- |
| 1 | Home menu | "Five pro tools. Zero uploads." |
| 2 | Convert & Resize | "HEIC → JPG/PNG/WEBP/BMP, your quality" |
| 3 | Crop & Rotate | "Precise crop, rotate & flip" |
| 4 | Color & Filters | "Color, warmth & one-touch looks" |
| 5 | Blur & Markup | "Hide faces & sensitive info" |
| 6 | Watermark | "Brand it with text or a logo" |

Keep #1 (Home) and one "hero" edit as the first two shots — they're what users
see first in the store.

## How to capture screenshots (dev build required)

This app uses Skia + Reanimated worklets, so screenshots must come from a **dev
build or release build — not Expo Go**.

### iOS (Simulator, easiest for exact pixel sizes)

```bash
npx expo run:ios          # build & launch on a simulator
```

- **6.9"** → run on **iPhone 16 Pro Max** simulator → `Cmd+S` (or Device ▸ Save
  Screen) → produces **1290×2796**.
- **iPad 13"** → run on **iPad Pro 13-inch (M4)** simulator → **2064×2752**.
- Screenshots must have **no transparency and no rounded corners** (simulator
  captures are already correct).

### Android (emulator or device)

```bash
npx expo run:android
adb exec-out screencap -p > docs/promotion/android/screenshots/phone/01-home.png
```

- Use a phone emulator at **1080×1920** or **1080×2400** (portrait).
- 2–8 shots, min 320 px on the short side.

## Naming convention

Number files so store order is obvious: `01-home.png`, `02-convert.png`, … Delete
the `.gitkeep` placeholder in a folder once you add real images.

## Verify a file's dimensions before uploading

```bash
sips -g pixelWidth -g pixelHeight -g hasAlpha <file>.png
```

## Regenerating the images (1.0.2+)

All images here are rendered from real captures of the app:

1. Install the build on the Android emulator, open the sample photo
   (`scripts/screenshots/sample/tabby.jpg`, CC0 — "Tabby cat with blue eyes" on
   Wikimedia Commons, no attribution needed) and capture each screen with
   `adb exec-out screencap -p` into `scripts/screenshots/raw/` (phone, 1080×2220)
   and `raw/tablet/` (`adb shell wm size 1536x2048 && adb shell wm density 320`).
2. Run `scripts/screenshots/render.sh`. It crops the Android system bars, frames
   each shot with its caption at every store size, renders the feature graphic,
   and refreshes the release site and portfolio images when those repos sit next
   to this one.
