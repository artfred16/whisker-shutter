import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';
import { colors, font, spacing } from '../theme';

type Props = {
  label?: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
};

export function HeaderButton({ label, icon, onPress }: Props) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={styles.btn}>
      <Ionicons name={icon} size={18} color={colors.accent} />
      {label && <Text style={styles.label}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: Platform.OS === 'web' ? spacing.lg : 0 },
  label: { color: colors.accent, fontSize: font.body, fontWeight: '600' },
});
