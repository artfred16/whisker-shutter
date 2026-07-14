import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, font, radius, spacing } from '../theme';

export type SegmentOption<T extends string> = {
  label: string;
  value: T;
};

type Props<T extends string> = {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  scroll?: boolean;
};

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  scroll,
}: Props<T>) {
  const items = options.map((opt) => {
    const active = opt.value === value;
    return (
      <Pressable
        key={opt.value}
        onPress={() => onChange(opt.value)}
        style={[styles.item, active && styles.itemActive, scroll && styles.itemScroll]}
      >
        <Text style={[styles.label, active && styles.labelActive]}>{opt.label}</Text>
      </Pressable>
    );
  });

  if (scroll) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {items}
      </ScrollView>
    );
  }
  return <View style={styles.track}>{items}</View>;
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  scrollContent: { gap: spacing.sm, paddingVertical: 2 },
  item: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemScroll: {
    flex: 0,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surfaceAlt,
  },
  itemActive: { backgroundColor: colors.primary },
  label: { color: colors.textDim, fontSize: font.small, fontWeight: '600' },
  labelActive: { color: '#0B1120', fontWeight: '800' },
});
