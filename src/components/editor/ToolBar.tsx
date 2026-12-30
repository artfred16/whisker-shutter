import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, spacing } from '../../theme';

export type ToolId = 'crop' | 'color' | 'blur' | 'text' | 'sticker' | 'resize';

export type ToolDef = {
  id: ToolId;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
};

export const TOOLS: ToolDef[] = [
  { id: 'crop', label: 'Crop', icon: 'crop' },
  { id: 'color', label: 'Color', icon: 'color-filter' },
  { id: 'blur', label: 'Blur', icon: 'brush' },
  { id: 'text', label: 'Text', icon: 'text' },
  { id: 'sticker', label: 'Stickers', icon: 'happy' },
  { id: 'resize', label: 'Resize', icon: 'resize' },
];

type Props = {
  active: ToolId | null;
  onSelect: (id: ToolId) => void;
  /** A list in the side panel instead of a row at the bottom. */
  side?: boolean;
};

export function ToolBar({ active, onSelect, side }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, side && styles.barSide, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      <View style={side ? styles.contentSide : styles.content}>
        {TOOLS.map((tool) => {
          const isActive = tool.id === active;
          return (
            <Pressable
              key={tool.id}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onSelect(tool.id);
              }}
              accessibilityRole="button"
              style={side ? styles.itemSide : styles.item}
            >
              <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
                <Ionicons
                  name={tool.icon}
                  size={22}
                  color={isActive ? '#26150A' : colors.text}
                />
              </View>
              <Text style={[styles.label, side && styles.labelSide, isActive && styles.labelActive]}>{tool.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  // Six tools fit any phone width: spread them evenly instead of a scroller that
  // clipped the last one off the edge.
  content: { flexDirection: 'row', paddingHorizontal: spacing.sm },
  item: { flex: 1, alignItems: 'center', gap: 4 },
  barSide: { flex: 1, borderTopWidth: 0, paddingTop: spacing.lg },
  contentSide: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  itemSide: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  labelSide: { color: colors.text, fontSize: font.body },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: { backgroundColor: colors.primary },
  label: { color: colors.textDim, fontSize: font.tiny, fontWeight: '600' },
  labelActive: { color: colors.text, fontWeight: '800' },
});
