#!/bin/bash
# Makes release/<version>/Whisker-Shutter-<version>.ipa for real iPhones and iPads, without signing.
# Sideloadly signs it with the Apple ID of the person who installs it. With a free Apple ID it works for 7 days.
#   scripts/ipa.sh              the .ipa
#   scripts/ipa.sh --simulator  the same release build for a simulator, to try it first
set -euo pipefail
cd "$(dirname "$0")/.."
export LANG=en_US.UTF-8
npx tsc --noEmit
CI=1 npx expo prebuild -p ios --no-install
(cd ios && pod install)

sdk=iphoneos platform="iOS"
if [ "${1:-}" = --simulator ]; then sdk=iphonesimulator platform="iOS Simulator"; fi
xcodebuild -workspace ios/WhiskerShutter.xcworkspace -scheme WhiskerShutter -configuration Release \
  -destination "generic/platform=$platform" -derivedDataPath ios/build -quiet \
  CODE_SIGNING_ALLOWED=NO ARCHS=arm64 ONLY_ACTIVE_ARCH=NO build
app="ios/build/Build/Products/Release-$sdk/WhiskerShutter.app"
[ -s "$app/main.jsbundle" ] || { echo "The app's own code is missing from the build."; exit 1; }
if [ "$sdk" = iphonesimulator ]; then echo "$PWD/$app"; exit; fi

version="$(node -p 'require("./app.json").expo.version')"
[ "$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$app/Info.plist")" = "$version" ] || { echo "The build has another version."; exit 1; }
[ "$(lipo -archs "$app/WhiskerShutter")" = arm64 ] || { echo "It is not built for real devices."; exit 1; }
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
mkdir -p "$work/Payload" "release/$version"
ditto "$app" "$work/Payload/WhiskerShutter.app"
out="$PWD/release/$version/Whisker-Shutter-$version.ipa"; rm -f "$out"
(cd "$work" && zip -qry "$out" Payload)
ls -l "$out"; shasum -a 256 "$out"
