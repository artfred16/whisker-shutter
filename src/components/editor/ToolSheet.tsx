import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, spacing } from '../../theme';

type Props = {
  title: string;
  onApply: () => void;
  onCancel: () => void;
  applying?: boolean;
  applyDisabled?: boolean;
  /** Hide the bottom action row (e.g. while the keyboard is up). */
  compact?: boolean;
  /** Fills the side panel instead of sliding up over the bottom. */
  side?: boolean;
  children: ReactNode;
};

/**
 * Contextual panel that replaces the tool bar while a tool is open. Controls sit on top,
 * Cancel / Apply sit at the bottom under the thumb (like the system photo editors), and
 * the panel is only as tall as its controls so the photo keeps most of the screen.
 */
export function ToolSheet({ title, onApply, onCancel, applying, applyDisabled, compact, side, children }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const applyOff = applying || applyDisabled;
  return (
    <Animated.View entering={side ? undefined : SlideInDown.duration(180)} style={[styles.sheet, side && styles.sheetSide]}>
      <ScrollView
        style={side ? styles.scrollSide : { maxHeight: height * 0.34 }}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <Animated.View entering={FadeIn.duration(150)} style={styles.body}>
          {children}
        </Animated.View>
      </ScrollView>

      {!compact && (
        <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
          <Pressable
            onPress={onCancel}
            disabled={applying}
            hitSlop={8}
            accessibilityLabel={`Cancel ${title}`}
            style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
          >
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onApply();
            }}
            disabled={applyOff}
            hitSlop={8}
            accessibilityLabel={`Apply ${title}`}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.applyBtn,
              pressed && styles.pressed,
              applyOff && styles.disabled,
            ]}
          >
            <Ionicons name="checkmark" size={26} color="#26150A" />
          </Pressable>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  sheetSide: { flex: 1, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  scrollSide: { flex: 1 },
  bodyContent: { paddingTop: spacing.lg, paddingBottom: spacing.sm },
  body: { paddingHorizontal: spacing.lg, gap: spacing.md },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  actionBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  applyBtn: { backgroundColor: colors.primary },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.35 },
  title: { flex: 1, textAlign: 'center', color: colors.text, fontSize: font.body, fontWeight: '700' },
});
