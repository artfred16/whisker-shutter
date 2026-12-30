import { Ionicons } from '@expo/vector-icons';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, spacing } from '../theme';
import { useWideLayout } from '../hooks/useWideLayout';
import { HAS_MOUSE } from '../utils/pointer';
import { Button } from './Button';

type Props = {
  title: string;
  subtitle: string;
  onLibrary: () => unknown;
  onCamera: () => unknown;
  /** When provided, there is also a button to pick several photos. */
  onSeveral?: () => unknown;
  /** When provided, shows a close button (e.g. to exit the Studio empty state). */
  onClose?: () => void;
};

/** Full-bleed empty state shown before an image is chosen. */
export function PickPrompt({ title, subtitle, onLibrary, onCamera, onSeveral, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { wide } = useWideLayout();
  // Picking can take several seconds (the picker copies the full-size photo), so show
  // progress instead of looking stuck. Buttons stay tappable: if Android kills the
  // picker its promise may never settle, and disabled buttons would trap the user.
  const [busy, setBusy] = useState<false | 'one' | 'several'>(false);
  const token = useRef(0);
  const run = useCallback(
    (pick: () => unknown, what: 'one' | 'several' = 'one') => async () => {
      const mine = ++token.current;
      setBusy(what);
      try {
        await pick();
      } catch {
        // A cancelled/overlapping picker is not an error the user needs to see.
      } finally {
        if (token.current === mine) setBusy(false);
      }
    },
    [],
  );
  return (
    <View style={styles.wrap}>
      {onClose && (
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={[styles.close, { top: insets.top + spacing.sm }]}
        >
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
      )}
      <View style={[styles.dropZone, wide && styles.column]}>
        {busy ? (
          <>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.title}>{busy === 'several' ? 'Opening photos…' : 'Opening photo…'}</Text>
            <Text style={styles.subtitle}>Large photos can take a few seconds.</Text>
          </>
        ) : (
          <>
            <View style={styles.iconCircle}>
              <Ionicons name="images-outline" size={34} color={colors.accent} />
            </View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </>
        )}
      </View>
      <View style={[styles.actions, wide && styles.column]}>
        <Button title="Choose photo" icon="image-outline" onPress={run(onLibrary)} fullWidth />
        {onSeveral && (
          <Button
            title="Choose several photos"
            icon="images-outline"
            variant="secondary"
            onPress={run(onSeveral, 'several')}
            fullWidth
          />
        )}
        {/* A computer would only show the same file window again. */}
        {!HAS_MOUSE && (
          <Button
            title="Take photo"
            icon="camera-outline"
            variant="secondary"
            onPress={run(onCamera)}
            fullWidth
          />
        )}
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
  column: { width: '100%', maxWidth: 560, alignSelf: 'center' },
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
