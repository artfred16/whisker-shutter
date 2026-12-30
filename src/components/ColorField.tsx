import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { colors, font, radius, spacing } from '../theme';
import { useBackHandler } from '../utils/back';
import { colorLabel } from '../utils/color';
import { Button } from './Button';
import { ColorPicker } from './ColorPicker';

type Props = {
  value: string;
  presets: string[];
  onChange: (hex: string) => void;
};

/**
 * A row of preset color swatches plus a "custom" circle that opens a color
 * picker popup — keeps the tool panel compact.
 */
export function ColorSwatchRow({ value, presets, onChange }: Props) {
  const [open, setOpen] = useState(false);
  // On phones the pop-up handles Back itself.
  useBackHandler(open && Platform.OS === 'web', () => setOpen(false));
  const norm = value.toLowerCase();
  const isCustom = !presets.some((c) => c.toLowerCase() === norm);

  return (
    <View style={styles.row}>
      {presets.map((c) => (
        <Pressable
          key={c}
          onPress={() => onChange(c)}
          accessibilityRole="button"
          accessibilityLabel={colorLabel(c)}
          style={[styles.swatch, { backgroundColor: c }, norm === c.toLowerCase() && styles.active]}
        />
      ))}
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Custom color"
        style={[
          styles.swatch,
          styles.custom,
          { backgroundColor: isCustom ? value : colors.surfaceAlt },
          isCustom && styles.active,
        ]}
      >
        <Ionicons name="color-palette" size={17} color={isCustom ? '#fff' : colors.textDim} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        {/* Modals render outside the app's GestureHandlerRootView, so the picker's
            drag gesture needs its own root here. */}
        <GestureHandlerRootView style={styles.flex}>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
            <Pressable style={styles.card} onPress={() => {}}>
              <Text style={styles.title}>Pick a color</Text>
              <ColorPicker value={value} onChange={onChange} />
              <Button title="Done" icon="checkmark" onPress={() => setOpen(false)} fullWidth />
            </Pressable>
          </Pressable>
        </GestureHandlerRootView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  active: { borderColor: colors.text },
  custom: { alignItems: 'center', justifyContent: 'center', borderColor: colors.border },
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  title: { color: colors.text, fontSize: font.h3, fontWeight: '700' },
});
