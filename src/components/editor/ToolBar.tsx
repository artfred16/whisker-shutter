import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, spacing } from '../../theme';

export type ToolId = 'crop' | 'color' | 'blur' | 'text' | 'resize';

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
  { id: 'resize', label: 'Resize', icon: 'resize' },
];

type Props = {
  active: ToolId | null;
  onSelect: (id: ToolId) => void;
};

export function ToolBar({ active, onSelect }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      <View style={styles.content}>
        {TOOLS.map((tool) => {
          const isActive = tool.id === active;
          return (
            <Pressable
              key={tool.id}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onSelect(tool.id);
              }}
              style={styles.item}
            >
              <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
                <Ionicons
                  name={tool.icon}
                  size={22}
                  color={isActive ? '#26150A' : colors.text}
                />
              </View>
              <Text style={[styles.label, isActive && styles.labelActive]}>{tool.label}</Text>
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
  // Five tools fit any phone width: spread them evenly instead of a scroller that
  // clipped the last one off the edge.
  content: { flexDirection: 'row', paddingHorizontal: spacing.sm },
  item: { flex: 1, alignItems: 'center', gap: 4 },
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
