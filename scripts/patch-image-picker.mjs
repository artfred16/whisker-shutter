// Runs after `npm install`. Makes one change to expo-image-picker's phone code: when several photos are
// picked and one can't be read (damaged, or only in the cloud), Expo gives none of them. With this it
// gives that one without a uri, so Convert & Resize lists it as failed and goes on with the rest.
// "buildFromSource" in package.json makes the build use this code instead of Expo's compiled copy.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const picker = join(import.meta.dirname, '../node_modules/expo-image-picker');
const PATCHES = [
  {
    file: 'android/src/main/java/expo/modules/imagepicker/MediaHandler.kt',
    from: `        MediaType.IMAGE -> handleImage(uri, options)
`,
    to: `        MediaType.IMAGE -> try {
          handleImage(uri, options)
        } catch (cause: Exception) { // Whisker Shutter: one unreadable photo doesn't fail the others
          if (cause is kotlinx.coroutines.CancellationException || bareResult.size < 2) throw cause
          ImagePickerAsset(
            type = MediaType.IMAGE,
            fileName = runCatching { getAdditionalFileData(uri)?.fileName }.getOrNull()
          )
        }
`,
  },
  {
    file: 'ios/MediaHandler.swift',
    from: `      if itemProvider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
        return try await handleImage(from: selectedItem)
      }
`,
    to: `      if itemProvider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
        do {
          return try await handleImage(from: selectedItem)
        } catch { // Whisker Shutter: one unreadable photo doesn't fail the others
          if selection.count < 2 { throw error }
          return AssetInfo(assetId: selectedItem.assetIdentifier, fileName: itemProvider.suggestedName)
        }
      }
`,
  },
];

if (existsSync(picker)) {
  for (const { file, from, to } of PATCHES) {
    const path = join(picker, file);
    const code = readFileSync(path, 'utf8');
    if (code.includes(to)) continue;
    if (code.split(from).length !== 2) throw new Error(`expo-image-picker has changed: look at scripts/patch-image-picker.mjs (${file}).`);
    writeFileSync(path, code.replace(from, () => to));
  }
}
