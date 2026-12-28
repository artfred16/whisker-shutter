# Whisker Shutter

A cross-platform (iOS + Android) photo editor built with **Expo (SDK 57)** and
**React Native**, using **React Native Skia** for GPU-accelerated image
processing. All editing happens on-device — photos never leave the phone.

## Features

From the home menu:

| Tool | What it does |
| --- | --- |
| **Convert & Resize** | Read HEIC / JPG / PNG, export as **JPG, PNG, WEBP or BMP**, with a compression-quality slider and a resize (scale %) control. |
| **Crop & Rotate** | Draggable, resizable crop box with aspect-ratio presets (1:1, 4:5, 3:4, 4:3, 16:9, 9:16, original, free), plus rotate and flip. |
| **Color & Filters** | Brightness, contrast, saturation and warmth sliders + one-touch looks (Vivid, Mono, Warm, Cool, Fade), via Skia color matrices. |
| **Blur & Markup** | Paint over regions to **blur or pixelate** them (hide faces / sensitive info), or draw freehand annotations in any color. |
| **Watermark** | Stamp custom **text** or a **logo image**, with a 3×3 placement grid, size and opacity controls. |

Every editor can **Save** to the photo library and **Share** via the OS share sheet.

## Download and support

Get the latest Android build, or the early beta for iPhone and iPad (installed from a computer
with Sideloadly), from the download page:
[artfred16.github.io/releases/whisker](https://artfred16.github.io/releases/whisker/).

Whisker Shutter is free, with no ads and no tracking. If it saves you time, you can
[☕ buy me a coffee](https://buymeacoffee.com/artfred16). Thank you!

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
  JPG / PNG / WEBP / BMP.
- **BMP** export is uncompressed and produced by a small custom 24-bit encoder
  (`src/utils/bmp.ts`) fed from Skia's raw pixels — handy for lossless pipelines,
  but files are large.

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
