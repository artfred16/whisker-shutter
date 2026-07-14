import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../theme';
import { Button } from './Button';

type Props = {
  onApply: () => void;
  onCancel: () => void;
  applying?: boolean;
  disabled?: boolean;
};

/** Bottom bar used when a tool runs inside a Studio session: commit or discard. */
export function ApplyBar({ onApply, onCancel, applying, disabled }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <View style={styles.cancel}>
        <Button
          title="Cancel"
          icon="close"
          variant="ghost"
          onPress={onCancel}
          disabled={applying}
          fullWidth
        />
      </View>
      <View style={styles.apply}>
        <Button
          title="Apply"
          icon="checkmark"
          onPress={onApply}
          loading={applying}
          disabled={disabled}
          fullWidth
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cancel: { flex: 1 },
  apply: { flex: 1.4 },
});
