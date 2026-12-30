<img src="https://artfred16.github.io/releases/assets/img/whisker/icon.png" width="96" alt="Whisker Shutter icon">

# Whisker Shutter

**Snap it. Tweak it. Keep it yours.**

A photo editor that does everything on your device: convert, crop, fix colors, blur and watermark. Your photos are never uploaded. Built with **Expo (SDK 57)**, **React Native** and **React Native Skia**.

**[Download](https://artfred16.github.io/releases/whisker/)** for Android, or iPhone and iPad (early beta) · [Open in your browser](https://whisker-shutter.pages.dev) (beta) · [Buy me a coffee](https://buymeacoffee.com/artfred16)

<p>
  <img src="https://artfred16.github.io/releases/assets/img/whisker/01-home.jpg" width="19%" alt="Home screen with all the tools">
  <img src="https://artfred16.github.io/releases/assets/img/whisker/02-crop.jpg" width="19%" alt="Crop tool">
  <img src="https://artfred16.github.io/releases/assets/img/whisker/03-color.jpg" width="19%" alt="Color tool">
  <img src="https://artfred16.github.io/releases/assets/img/whisker/04-blur.jpg" width="19%" alt="Blur tool">
  <img src="https://artfred16.github.io/releases/assets/img/whisker/05-text.jpg" width="19%" alt="Text watermark">
</p>

## Features

From the home menu:

| Tool | What it does |
| --- | --- |
| **Convert & Resize** | Read HEIC / JPG / PNG, export as **JPG, PNG, WEBP or BMP**, with a compression-quality slider and a resize (scale %) control. Also for many photos at once: one that can't be read is listed as failed, and the rest go on. |
| **Crop & Rotate** | Draggable, resizable crop box with aspect-ratio presets (1:1, 4:5, 3:4, 4:3, 16:9, 9:16, original, free), plus rotate and flip. |
| **Color & Filters** | Brightness, contrast, saturation and warmth sliders + one-touch looks (Vivid, Mono, Warm, Cool, Fade), via Skia color matrices. |
| **Blur & Markup** | Paint over regions to **blur or pixelate** them (hide faces / sensitive info), or draw freehand annotations in any color. |
| **Stickers & Emoji** (in Studio) | Put cat stickers drawn for the app, or the system's emoji, on the photo. Move, resize and turn them, as many as you like. |
| **Watermark** | Stamp custom **text** or a **logo image**, with a 3×3 placement grid, size and opacity controls. |

Every editor can **Save** to the photo library and **Share** via the OS share sheet.

**Studio** puts all these tools on one photo and saves it as a project, to go on later. Projects stay on the device. In the
web version they stay in that browser: clearing the site's data, or closing a private window, deletes them.

## Tech

- `expo-router`-free React Navigation native stack
- `expo-image-picker` / `expo-media-library` / `expo-sharing`
- `expo-image-manipulator` (crop / resize / rotate / format conversion)
- `@shopify/react-native-skia` (color, blur, pixelate, markup, watermark, full-res export)
- `react-native-gesture-handler` + `react-native-reanimated` (crop & drawing gestures)

## Running it

```bash
npm install

# Skia + Reanimated worklets need a dev build (not plain Expo Go) for full support:
npx expo run:ios       # or: npx expo run:android
```

You can also start Metro with `npx expo start` and open a development build.

> **Note:** the first `expo run:*` will generate the native `ios/` and `android/`
> projects and install pods/gradle — that takes a few minutes the first time.

## Format notes

- **HEIC** is supported as **input** (decoded natively; iOS always, Android
  depends on OS version). No RN library can *encode* HEIC, so output formats are
  JPG / PNG / WEBP / BMP. In browsers only Safari reads HEIC.
- **BMP** export is uncompressed and produced by a small custom 24-bit encoder
  (`src/utils/bmp.ts`) fed from Skia's raw pixels — handy for lossless pipelines,
  but files are large.
- **JPG** and **BMP** have no transparency: what is see-through in a PNG or WEBP becomes white.

## Project layout

```
App.tsx                 Navigation + providers
src/
  screens/              One screen per tool + HomeScreen
  components/            Button, Panel, Segmented, LabeledSlider, Stage, CropOverlay, ...
  hooks/                usePickedImage, useExport
  utils/                media, skia, bmp, colorMatrix, retouch, geometry
  theme.ts              Design tokens
```

## Configuration

Copy `.env.example` to `.env` and set `EXPO_TOKEN` if you use EAS / CI. `.env`
is gitignored.

## License

**Proprietary — © 2026 Artfred Dela Cruz. All rights reserved.** This source is published for viewing and portfolio purposes only; no permission is granted to use, copy, modify, or distribute it without prior written consent. See [LICENSE](LICENSE). The Expo template it was started from is covered by [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Support

The app is free, with no ads and no tracking. If it saves you time, you can
[☕ buy me a coffee](https://buymeacoffee.com/artfred16). Thank you!
