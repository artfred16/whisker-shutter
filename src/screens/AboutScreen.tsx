import { Ionicons } from '@expo/vector-icons';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, spacing } from '../theme';
import type { ScreenProps } from '../navigation/types';

const APP_VERSION = '1.0.0';

const CAPABILITIES: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
  { icon: 'sparkles', text: 'Studio — one photo, every tool, edits that stack up' },
  { icon: 'swap-horizontal', text: 'Convert HEIC/JPG/PNG to JPG, PNG, WEBP or BMP' },
  { icon: 'crop', text: 'Crop, straighten, rotate and flip' },
  { icon: 'color-filter', text: 'Brightness, contrast, saturation, warmth & filters' },
  { icon: 'brush', text: 'Blur or pixelate to hide details, and freehand markup' },
  { icon: 'water', text: 'Text and logo watermarks' },
];

export default function AboutScreen(_props: ScreenProps<'About'>) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View style={styles.logo}>
          <Image source={require('../../assets/logo.png')} style={styles.logoImg} resizeMode="contain" />
        </View>
        <Text style={styles.name}>Whisker Shutter</Text>
        <Text style={styles.version}>Version {APP_VERSION}</Text>
        <Text style={styles.blurb}>
          A fast, private photo editor — convert, crop, retouch, mark up and watermark, all on your device.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>WHAT IT DOES</Text>
        {CAPABILITIES.map((c) => (
          <View key={c.text} style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name={c.icon} size={18} color={colors.primary} />
            </View>
            <Text style={styles.rowText}>{c.text}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>PRIVACY</Text>
        <View style={styles.row}>
          <View style={styles.rowIcon}>
            <Ionicons name="lock-closed" size={18} color={colors.success} />
          </View>
          <Text style={styles.rowText}>
            Every edit runs on-device. Your photos and projects never leave your phone — nothing is uploaded.
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>MADE BY</Text>
        <Pressable style={styles.row} onPress={() => Linking.openURL('https://artfred16.github.io/')}>
          <View style={styles.rowIcon}>
            <Ionicons name="person" size={18} color={colors.accent} />
          </View>
          <View style={styles.creditText}>
            <Text style={styles.rowText}>artfred16</Text>
            <Text style={styles.link}>artfred16.github.io</Text>
          </View>
          <Ionicons name="open-outline" size={18} color={colors.textDim} />
        </Pressable>
      </View>

      <Text style={styles.footer}>© {new Date().getFullYear()} artfred16</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.lg },
  header: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.md },
  logo: {
    width: 88,
    height: 88,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  logoImg: { width: 72, height: 72 },
  name: { color: colors.text, fontSize: font.h1, fontWeight: '800' },
  version: { color: colors.textDim, fontSize: font.small },
  blurb: {
    color: colors.textDim,
    fontSize: font.body,
    textAlign: 'center',
    lineHeight: 21,
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardLabel: {
    color: colors.textFaint,
    fontSize: font.tiny,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, color: colors.text, fontSize: font.small, lineHeight: 19 },
  creditText: { flex: 1 },
  link: { color: colors.accent, fontSize: font.small, fontWeight: '600' },
  footer: { color: colors.textFaint, fontSize: font.small, textAlign: 'center', marginTop: spacing.sm },
});
