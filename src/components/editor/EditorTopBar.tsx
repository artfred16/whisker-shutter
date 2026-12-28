import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, spacing } from '../../theme';

type Props = {
  onClose: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onExport: () => void;
  canUndo: boolean;
  canRedo: boolean;
  canReset: boolean;
  exporting?: boolean;
  /** Disable export (e.g. a tool is mid-edit) without showing the busy spinner. */
  locked?: boolean;
};

function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}

export function EditorTopBar({
  onClose,
  onUndo,
  onRedo,
  onReset,
  onExport,
  canUndo,
  canRedo,
  canReset,
  exporting,
  locked,
}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + spacing.xs }]}>
      <IconButton icon="close" label="Close" onPress={onClose} />

      <View style={styles.center}>
        <IconButton icon="arrow-undo" label="Undo" onPress={onUndo} disabled={!canUndo} />
        <IconButton icon="arrow-redo" label="Redo" onPress={onRedo} disabled={!canRedo} />
        <IconButton icon="refresh" label="Reset" onPress={onReset} disabled={!canReset} />
      </View>

      <Pressable
        onPress={onExport}
        disabled={exporting || locked}
        style={({ pressed }) => [
          styles.export,
          pressed && styles.pressed,
          (exporting || locked) && styles.disabled,
        ]}
      >
        {exporting ? (
          <ActivityIndicator size="small" color="#26150A" />
        ) : (
          <>
            <Ionicons name="download-outline" size={16} color="#26150A" />
            <Text style={styles.exportLabel}>Export</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  center: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.3 },
  export: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    height: 38,
    borderRadius: radius.pill,
    minWidth: 92,
    justifyContent: 'center',
  },
  exportLabel: { color: '#26150A', fontWeight: '800', fontSize: font.small },
});
