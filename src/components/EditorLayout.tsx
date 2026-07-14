import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { colors, spacing } from '../theme';

type Props = {
  /** The preview area (image / canvas), shown at a fixed height on top. */
  preview: ReactNode;
  /** Scrollable control panels. */
  children: ReactNode;
  /** Pinned bottom bar (usually <ActionBar/>). */
  actionBar?: ReactNode;
  previewHeight?: number;
};

export function EditorLayout({ preview, children, actionBar, previewHeight }: Props) {
  const { height } = useWindowDimensions();
  const h = previewHeight ?? Math.min(height * 0.44, 420);
  return (
    <View style={styles.root}>
      <View style={{ height: h }}>{preview}</View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {actionBar}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
});
