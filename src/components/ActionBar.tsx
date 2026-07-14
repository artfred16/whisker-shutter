import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../theme';
import { Button } from './Button';

type Props = {
  onSave: () => void;
  onShare: () => void;
  saving?: boolean;
  disabled?: boolean;
  saveLabel?: string;
};

/** Sticky bottom bar with the two primary output actions. */
export function ActionBar({ onSave, onShare, saving, disabled, saveLabel = 'Save' }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <View style={styles.share}>
        <Button
          title="Share"
          icon="share-outline"
          variant="secondary"
          onPress={onShare}
          disabled={disabled || saving}
          fullWidth
        />
      </View>
      <View style={styles.save}>
        <Button
          title={saveLabel}
          icon="download-outline"
          onPress={onSave}
          loading={saving}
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
  share: { flex: 1 },
  save: { flex: 1.4 },
});
