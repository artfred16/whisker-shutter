import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { APP_NAME, APP_VERSION, DEVICE, NAME_STORY, PROJECTS_NOTE, SLOGAN, markWelcomeSeen } from '../brand';
import { Button } from '../components/Button';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWideLayout } from '../hooks/useWideLayout';
import { colors, font, radius, spacing } from '../theme';
import type { ScreenProps } from '../navigation/types';

const DOWNLOAD_URL = 'https://artfred16.github.io/releases/whisker/';
const COFFEE_URL = 'https://buymeacoffee.com/artfred16';
const PORTFOLIO_URL = 'https://artfred16.github.io/';

const CAPABILITIES: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
  { icon: 'sparkles', text: 'Studio — one photo, every tool, edits that stack up' },
  { icon: 'swap-horizontal', text: 'Convert HEIC/JPG/PNG to JPG, PNG, WEBP or BMP, one photo or many at once' },
  { icon: 'crop', text: 'Crop with aspect ratios, rotate and flip' },
  { icon: 'color-filter', text: 'Brightness, contrast, saturation, warmth & filters' },
  { icon: 'brush', text: 'Blur or pixelate to hide details, and freehand markup' },
  { icon: 'water', text: 'Text and logo watermarks' },
  { icon: 'happy', text: 'Cat stickers and emoji to move, resize and turn' },
];

/** The About page (ⓘ on Home), which doubles as the one-time welcome on first launch. */
export default function AboutScreen({ navigation, route }: ScreenProps<'About'>) {
  const welcome = route.params?.welcome ?? false;
  const insets = useSafeAreaInsets();
  const { wide } = useWideLayout();
  const still = useReducedMotion();
  useEffect(() => {
    if (welcome) markWelcomeSeen();
  }, [welcome]);
  const enter = (i: number) => (still ? undefined : FadeInDown.delay(150 + i * 80).duration(320));

  return (
    <View style={styles.root}>
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        wide && styles.contentWide,
        { paddingTop: welcome ? insets.top + spacing.xl : spacing.lg, paddingBottom: welcome ? spacing.lg : insets.bottom + spacing.xl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Animated.View entering={still ? undefined : ZoomIn.springify().damping(14)} style={styles.logo}>
          <Image source={require('../../assets/logo.png')} style={styles.logoImg} resizeMode="contain" accessibilityIgnoresInvertColors />
        </Animated.View>
        <Animated.Text entering={enter(0)} style={styles.name} accessibilityRole="header">{APP_NAME}</Animated.Text>
        <Animated.Text entering={enter(1)} style={styles.slogan}>{SLOGAN}</Animated.Text>
        <Animated.Text entering={enter(2)} style={styles.blurb}>
          <Text style={styles.blurbName}>{APP_NAME}</Text> = {NAME_STORY}
        </Animated.Text>
        {!welcome && <Text style={styles.version}>Version {APP_VERSION}</Text>}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>WHAT IT DOES</Text>
        {CAPABILITIES.map((c) => (
          <View key={c.text} style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name={c.icon} size={18} color={colors.accent} />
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
            Every edit runs on-device. Your photos and projects never leave your {DEVICE} — nothing is uploaded.
          </Text>
        </View>
      </View>

      {PROJECTS_NOTE && (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>YOUR PROJECTS</Text>
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name="folder-open" size={18} color={colors.accent} />
            </View>
            <Text style={styles.rowText}>{PROJECTS_NOTE} Export the photos you want to be sure of.</Text>
          </View>
        </View>
      )}

      {Platform.OS === 'web' && (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>WORKS OFFLINE</Text>
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name="cloud-offline" size={18} color={colors.accent} />
            </View>
            <Text style={styles.rowText}>
              After the first visit it also opens without internet. Add it to your Home Screen to open it like an app.
            </Text>
          </View>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardLabel}>MADE BY</Text>
        <Pressable
          style={styles.row}
          onPress={() => Linking.openURL(DOWNLOAD_URL)}
          accessibilityRole="link"
          accessibilityLabel="artfred16, open the Whisker Shutter download page"
        >
          <View style={styles.rowIcon}>
            <Ionicons name="person" size={18} color={colors.accent} />
          </View>
          <View style={styles.creditText}>
            <Text style={styles.rowText}>artfred16</Text>
            <Text style={styles.link}>Download page and updates</Text>
          </View>
          <Ionicons name="open-outline" size={18} color={colors.textDim} />
        </Pressable>
        <Pressable
          style={styles.row}
          onPress={() => Linking.openURL(COFFEE_URL)}
          accessibilityRole="link"
          accessibilityLabel="Buy me a coffee"
        >
          <View style={[styles.rowIcon, styles.coffeeIcon]}>
            <Ionicons name="cafe" size={18} color="#1b1b1f" />
          </View>
          <View style={styles.creditText}>
            <Text style={styles.rowText}>Buy me a coffee</Text>
            <Text style={styles.link}>Free, no ads. A coffee keeps it going.</Text>
          </View>
          <Ionicons name="open-outline" size={18} color={colors.textDim} />
        </Pressable>
        <Pressable
          style={styles.row}
          onPress={() => Linking.openURL(PORTFOLIO_URL)}
          accessibilityRole="link"
          accessibilityLabel="More from Artfred, open my portfolio"
        >
          <View style={styles.rowIcon}>
            <Ionicons name="apps" size={18} color={colors.accent} />
          </View>
          <View style={styles.creditText}>
            <Text style={styles.rowText}>More from Artfred</Text>
            <Text style={styles.link}>My portfolio and other apps</Text>
          </View>
          <Ionicons name="open-outline" size={18} color={colors.textDim} />
        </Pressable>
      </View>

      <Text style={styles.footer}>© {new Date().getFullYear()} artfred16</Text>
    </ScrollView>
    {welcome && (
      <View style={[styles.welcomeBar, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={[styles.start, wide && styles.contentWide]}>
          <Button title="Start editing" icon="sparkles" onPress={() => navigation.replace('Home')} fullWidth />
        </View>
        <Text style={styles.version}>Version {APP_VERSION}</Text>
      </View>
    )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.lg },
  contentWide: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.md },
  logo: {
    width: 128,
    height: 128,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  logoImg: { width: 112, height: 112 },
  name: { color: colors.text, fontSize: font.h1, fontWeight: '800' },
  version: { color: colors.textFaint, fontSize: font.small, marginTop: spacing.xs },
  slogan: { color: colors.accent, fontSize: font.h3, fontWeight: '800', textAlign: 'center' },
  blurbName: { color: colors.text, fontWeight: '700' },
  start: { width: '100%' },
  welcomeBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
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
    backgroundColor: colors.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, color: colors.text, fontSize: font.small, lineHeight: 19 },
  creditText: { flex: 1 },
  coffeeIcon: { backgroundColor: '#ffdd00' },
  link: { color: colors.accent, fontSize: font.small, fontWeight: '600' },
  footer: { color: colors.textFaint, fontSize: font.small, textAlign: 'center', marginTop: spacing.sm },
});
