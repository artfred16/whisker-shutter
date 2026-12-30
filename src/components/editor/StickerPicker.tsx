import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { radius, colors, spacing } from '../../theme';
import { EMOJI, STICKERS } from '../../utils/stickerArt';
import { stickerThumb } from '../../utils/stickers';
import { Segmented, type SegmentOption } from '../Segmented';

type Kind = 'cats' | 'emoji';
const KINDS: SegmentOption<Kind>[] = [
  { label: 'Stickers', value: 'cats' },
  { label: 'Emoji', value: 'emoji' },
];

type Props = {
  onPick: (art: string) => void;
  /** Wraps over several lines in the side panel. On a phone it is a row to swipe. */
  side?: boolean;
};

/** Our own stickers and the system's emoji. Pressing one puts it on the photo. */
export function StickerPicker({ onPick, side }: Props) {
  const [kind, setKind] = useState<Kind>('cats');
  const buttons =
    kind === 'cats'
      ? STICKERS.map((s) => (
          <Choice key={s.id} label={`Add ${s.label}`} onPress={() => onPick(s.id)}>
            <Image source={{ uri: stickerThumb(s.id) }} style={styles.thumb} />
          </Choice>
        ))
      : EMOJI.map(([emoji, label]) => (
          <Choice key={emoji} label={`Add ${label}`} onPress={() => onPick(emoji)}>
            <Text style={styles.emoji} allowFontScaling={false}>{emoji}</Text>
          </Choice>
        ));
  return (
    <>
      <Segmented options={KINDS} value={kind} onChange={setKind} />
      {side ? (
        <View style={styles.wrap}>{buttons}</View>
      ) : (
        <ScrollView key={kind} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {buttons}
        </ScrollView>
      )}
    </>
  );
}

function Choice({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { gap: spacing.sm },
  choice: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  thumb: { width: 48, height: 48 },
  emoji: { fontSize: 32, lineHeight: 42 },
});
