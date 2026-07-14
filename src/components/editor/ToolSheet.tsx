import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { colors, font, radius, spacing } from '../../theme';

type Props = {
  title: string;
  onApply: () => void;
  onCancel: () => void;
  applying?: boolean;
  applyDisabled?: boolean;
  children: ReactNode;
};

/** Contextual panel that pops up above the tool bar when a tool is selected. */
export function ToolSheet({ title, onApply, onCancel, applying, applyDisabled, children }: Props) {
  return (
    <Animated.View
      entering={SlideInDown.duration(180)}
      style={styles.sheet}
    >
      <View style={styles.header}>
        <Pressable
          onPress={onCancel}
          disabled={applying}
          hitSlop={8}
          style={({ pressed }) => [styles.headerBtn, pressed && styles.pressed]}
        >
          <Ionicons name="close" size={22} color={colors.danger} />
        </Pressable>
        <Text style={styles.title}>{title}</Text>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            onApply();
          }}
          disabled={applying || applyDisabled}
          hitSlop={8}
          style={({ pressed }) => [
            styles.headerBtn,
            pressed && styles.pressed,
            (applying || applyDisabled) && styles.disabled,
          ]}
        >
          <Ionicons name="checkmark" size={24} color={colors.success} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View entering={FadeIn.duration(150)}>{children}</Animated.View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    maxHeight: 280,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.3 },
  title: { color: colors.text, fontSize: font.body, fontWeight: '800' },
  body: { paddingHorizontal: spacing.lg },
  bodyContent: { paddingVertical: spacing.md, gap: spacing.md },
});
