import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, spacing } from '../theme';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  /** Read out by screen readers. */
  label: string;
  onPress: () => void;
};

/**
 * The button in the top right corner of a project's picture. Put it next to the card's own
 * button, not inside it: iOS hides buttons inside other buttons from VoiceOver.
 */
export function PictureButton({ icon, label, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <View style={styles.circle}>
        <Ionicons name={icon} size={16} color={colors.surface} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 48 to touch, 28 to see. The padding is the gap to the card's edge plus its border.
  button: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 48,
    height: 48,
    padding: spacing.xs + 1,
    alignItems: 'flex-end',
  },
  pressed: { opacity: 0.7 },
  // Dark enough for the light icon to stay readable on a white picture (8:1).
  circle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
