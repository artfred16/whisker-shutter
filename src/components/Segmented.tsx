import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useWideLayout } from '../hooks/useWideLayout';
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
  const { wide } = useWideLayout();
  const items = options.map((opt) => {
    const active = opt.value === value;
    return (
      <Pressable
        key={opt.value}
        onPress={() => onChange(opt.value)}
        // Active last: the scroll chip background used to override it, hiding the selection.
        style={[styles.item, scroll ? styles.itemScroll : styles.itemFill, active && styles.itemActive]}
      >
        <Text style={[styles.label, active && styles.labelActive]}>{opt.label}</Text>
      </Pressable>
    );
  });

  // A mouse can't easily scroll sideways, and the side panel has room for a second line.
  if (scroll && wide) return <View style={styles.wrap}>{items}</View>;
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm },
  // `gap` is unreliable in a horizontal ScrollView's contentContainerStyle;
  // the scroll items carry their own marginRight instead (see itemScroll).
  scrollContent: { paddingVertical: 2, paddingRight: spacing.sm },
  item: {
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemFill: { flex: 1 },
  itemScroll: {
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surfaceAlt,
    marginRight: spacing.sm,
  },
  itemActive: { backgroundColor: colors.primary },
  label: { color: colors.textDim, fontSize: font.small, fontWeight: '600' },
  labelActive: { color: '#26150A', fontWeight: '800' },
});
