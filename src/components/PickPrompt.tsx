import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, spacing } from '../theme';
import { Button } from './Button';

type Props = {
  title: string;
  subtitle: string;
  onLibrary: () => void;
  onCamera: () => void;
  /** When provided, shows a close button (e.g. to exit the Studio empty state). */
  onClose?: () => void;
};

/** Full-bleed empty state shown before an image is chosen. */
export function PickPrompt({ title, subtitle, onLibrary, onCamera, onClose }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.wrap}>
      {onClose && (
        <Pressable
          onPress={onClose}
          hitSlop={10}
          style={[styles.close, { top: insets.top + spacing.sm }]}
        >
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
      )}
      <View style={styles.dropZone}>
        <View style={styles.iconCircle}>
          <Ionicons name="images-outline" size={34} color={colors.accent} />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <View style={styles.actions}>
        <Button title="Choose photo" icon="image-outline" onPress={onLibrary} fullWidth />
        <Button
          title="Take photo"
          icon="camera-outline"
          variant="secondary"
          onPress={onCamera}
          fullWidth
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: spacing.lg, gap: spacing.lg, justifyContent: 'center' },
  close: {
    position: 'absolute',
    left: spacing.md,
    zIndex: 10,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropZone: {
    flex: 1,
    maxHeight: 360,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: font.h3, fontWeight: '700' },
  subtitle: {
    color: colors.textDim,
    fontSize: font.small,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  actions: { gap: spacing.md },
});
