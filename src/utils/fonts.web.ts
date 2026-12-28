import { NotoSans_700Bold } from '@expo-google-fonts/noto-sans/700Bold';
import { NotoSansMono_700Bold } from '@expo-google-fonts/noto-sans-mono/700Bold';
import { NotoSerif_700Bold } from '@expo-google-fonts/noto-serif/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { Skia, type SkFont, type SkTypeface } from '@shopify/react-native-skia';
import { Asset } from 'expo-asset';

import type { FontKey } from './fonts';

export type { FontKey };

export const FONT_FAMILY: Record<FontKey, string> = {
  sans: 'WhiskerSans',
  serif: 'WhiskerSerif',
  mono: 'WhiskerMono',
  rounded: 'WhiskerRounded',
};

const SOURCES: Record<FontKey, number> = {
  sans: NotoSans_700Bold,
  serif: NotoSerif_700Bold,
  mono: NotoSansMono_700Bold,
  rounded: Nunito_800ExtraBold,
};

const typefaces = new Map<string, SkTypeface>();

/** Skia can't see the fonts installed on a computer, so the app brings its own. */
export async function loadFonts(): Promise<void> {
  await Promise.all(
    (Object.keys(SOURCES) as FontKey[]).map(async (key) => {
      const response = await fetch(Asset.fromModule(SOURCES[key]).uri);
      if (!response.ok) throw new Error(`Could not load the ${key} font (${response.status}).`);
      const bytes = await response.arrayBuffer();
      const typeface = Skia.Typeface.MakeFreeTypeFaceFromData(Skia.Data.fromBytes(new Uint8Array(bytes)));
      if (!typeface) throw new Error(`Could not read the ${key} font.`);
      typefaces.set(FONT_FAMILY[key], typeface);
      // The same font for the text box, so words don't change shape after typing.
      document.fonts.add(await new FontFace(FONT_FAMILY[key], bytes).load());
    }),
  );
}

export function boldFont(fontFamily: string, fontSize: number): SkFont {
  return Skia.Font(typefaces.get(fontFamily) ?? typefaces.get(FONT_FAMILY.sans), fontSize);
}

/** Skia's measureText has no web version, but the total letter width does. */
export function textWidth(font: SkFont, text: string): number {
  return font.getTextWidth(text);
}
