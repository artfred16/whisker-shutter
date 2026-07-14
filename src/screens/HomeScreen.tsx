import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, spacing } from '../theme';
import type { RootStackParamList, ScreenProps } from '../navigation/types';

type Feature = {
  route: keyof RootStackParamList;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
};

const FEATURES: Feature[] = [
  {
    route: 'Convert',
    title: 'Convert & Resize',
    subtitle: 'HEIC · JPG · PNG · WEBP · BMP, quality & size',
    icon: 'swap-horizontal',
    tint: '#4F8CFF',
  },
  {
    route: 'Crop',
    title: 'Crop & Rotate',
    subtitle: 'Aspect ratios, straighten, flip',
    icon: 'crop',
    tint: '#3ECF8E',
  },
  {
    route: 'Color',
    title: 'Color & Filters',
    subtitle: 'Brightness, contrast, saturation, warmth',
    icon: 'color-filter',
    tint: '#FFBE4F',
  },
  {
    route: 'Retouch',
    title: 'Blur & Markup',
    subtitle: 'Hide details, pixelate, draw on top',
    icon: 'brush',
    tint: '#B98CFF',
  },
  {
    route: 'Watermark',
    title: 'Watermark',
    subtitle: 'Text or logo, position & opacity',
    icon: 'water',
    tint: '#FF7AB6',
  },
];

export default function HomeScreen({ navigation }: ScreenProps<'Home'>) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.brandRow}>
        <View style={styles.logo}>
          <Ionicons name="aperture" size={26} color={colors.primary} />
        </View>
        <View>
          <Text style={styles.brand}>Whisker Shutter</Text>
          <Text style={styles.tagline}>Convert, crop, retouch & mark up</Text>
        </View>
      </View>

      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          navigation.navigate('Studio');
        }}
        style={({ pressed }) => [styles.hero, pressed && styles.cardPressed]}
      >
        <View style={styles.heroIcon}>
          <Ionicons name="sparkles" size={26} color="#0B1120" />
        </View>
        <View style={styles.heroText}>
          <Text style={styles.heroTitle}>Studio</Text>
          <Text style={styles.heroSubtitle}>
            One photo, every tool — edits stack up, then export.
          </Text>
        </View>
        <Ionicons name="arrow-forward" size={22} color="#0B1120" />
      </Pressable>

      <Text style={styles.sectionLabel}>SINGLE TOOLS</Text>

      <View style={styles.grid}>
        {FEATURES.map((f, index) => (
          <FeatureCard
            key={f.route}
            feature={f}
            wide={index === 0}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              navigation.navigate(f.route);
            }}
          />
        ))}
      </View>

      <Text style={styles.footnote}>
        All editing happens on-device. Your photos never leave your phone.
      </Text>
    </ScrollView>
  );
}

function FeatureCard({
  feature,
  wide,
  onPress,
}: {
  feature: Feature;
  wide?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        wide ? styles.cardWide : styles.cardHalf,
        pressed && styles.cardPressed,
      ]}
    >
      <View style={[styles.cardIcon, { backgroundColor: feature.tint + '22' }]}>
        <Ionicons name={feature.icon} size={24} color={feature.tint} />
      </View>
      <Text style={styles.cardTitle}>{feature.title}</Text>
      <Text style={styles.cardSubtitle} numberOfLines={2}>
        {feature.subtitle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { color: colors.text, fontSize: font.h1, fontWeight: '800' },
  tagline: { color: colors.textDim, fontSize: font.small },
  sectionLabel: {
    color: colors.textFaint,
    fontSize: font.tiny,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginTop: spacing.sm,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: 'rgba(11,17,32,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: { flex: 1 },
  heroTitle: { color: '#0B1120', fontSize: font.h2, fontWeight: '800' },
  heroSubtitle: { color: '#0B1120', opacity: 0.8, fontSize: font.small, lineHeight: 18 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
    justifyContent: 'flex-start',
  },
  cardWide: { width: '100%' },
  cardHalf: { width: '48%', flexGrow: 1, minHeight: 132 },
  cardPressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  cardIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  cardTitle: { color: colors.text, fontSize: font.h3, fontWeight: '700' },
  cardSubtitle: { color: colors.textDim, fontSize: font.small, lineHeight: 18 },
  footnote: {
    color: colors.textFaint,
    fontSize: font.small,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
