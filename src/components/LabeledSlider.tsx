import Slider from '@react-native-community/slider';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, font, spacing } from '../theme';

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** How to render the numeric value shown on the right. */
  format?: (v: number) => string;
  onChange: (v: number) => void;
  /** Value applied when the label is tapped (reset). Defaults to `resetTo`. */
  resetTo?: number;
};

export function LabeledSlider({
  label,
  value,
  min,
  max,
  step = 1,
  format,
  onChange,
  resetTo,
}: Props) {
  const display = format ? format(value) : String(Math.round(value));
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable
          onPress={() => resetTo !== undefined && onChange(resetTo)}
          hitSlop={8}
        >
          <Text style={styles.label}>{label}</Text>
        </Pressable>
        <Text style={styles.value}>{display}</Text>
      </View>
      <Slider
        minimumValue={min}
        maximumValue={max}
        step={step}
        // The slider's web version takes a starting value of 0 for "not set" and shows the
        // minimum instead. It rounds this one to 0.
        value={Platform.OS === 'web' && value === 0 ? 1e-9 : value}
        onValueChange={onChange}
        minimumTrackTintColor={colors.primary}
        maximumTrackTintColor={colors.border}
        thumbTintColor={colors.text}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: spacing.xs },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: -2,
  },
  label: { color: colors.textDim, fontSize: font.small, fontWeight: '600' },
  value: { color: colors.text, fontSize: font.small, fontWeight: '700' },
});
