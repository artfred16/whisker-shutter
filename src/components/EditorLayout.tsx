import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useWideLayout } from '../hooks/useWideLayout';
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
  const { wide, panelWidth } = useWideLayout();
  const h = previewHeight ?? Math.min(height * 0.44, 420);
  return (
    <View style={[styles.root, wide && styles.rootWide]}>
      <View style={wide ? styles.previewWide : { height: h }}>{preview}</View>
      <View style={wide ? [styles.panel, { width: panelWidth }] : styles.controls}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  rootWide: { flexDirection: 'row' },
  previewWide: { flex: 1 },
  controls: { flex: 1 },
  panel: { borderLeftWidth: 1, borderLeftColor: colors.border },
  scroll: { flex: 1 },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
});
