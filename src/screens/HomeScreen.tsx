import { APP_NAME, DEVICE, SLOGAN } from '../brand';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCallback, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import InstallCard from '../components/InstallCard';
import { Alert } from '../utils/alert';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWideLayout } from '../hooks/useWideLayout';
import { colors, font, radius, spacing } from '../theme';
import type { RootStackParamList, ScreenProps } from '../navigation/types';
import { deleteProject, listProjects, type Project } from '../editor/projectStore';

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
    tint: '#2E7DB8',
  },
  {
    route: 'Crop',
    title: 'Crop & Rotate',
    subtitle: 'Aspect ratios, rotate, flip',
    icon: 'crop',
    tint: '#2E9E6B',
  },
  {
    route: 'Color',
    title: 'Color & Filters',
    subtitle: 'Brightness, contrast, saturation, warmth',
    icon: 'color-filter',
    tint: '#B6801C',
  },
  {
    route: 'Retouch',
    title: 'Blur & Markup',
    subtitle: 'Hide details, pixelate, draw on top',
    icon: 'brush',
    tint: '#7E52C4',
  },
  {
    route: 'Watermark',
    title: 'Watermark',
    subtitle: 'Text or logo, position & opacity',
    icon: 'water',
    tint: '#C64B8A',
  },
];

export default function HomeScreen({ navigation }: ScreenProps<'Home'>) {
  const insets = useSafeAreaInsets();
  const { wide } = useWideLayout();
  const [projects, setProjects] = useState<Project[]>([]);

  // Refresh the recent list whenever Home comes back into focus (e.g. after saving).
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      listProjects()
        .then((list) => alive && setProjects(list))
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []),
  );

  const confirmDelete = (p: Project) => {
    Alert.alert('Delete project?', p.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteProject(p.id);
          setProjects(await listProjects());
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        wide && styles.contentWide,
        { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.brandRow}>
        <Pressable
          onPress={() => navigation.navigate('About', { welcome: false })}
          style={({ pressed }) => [styles.logo, pressed && styles.cardPressed]}
        >
          <Image
            source={require('../../assets/logo.png')}
            style={styles.logoImg}
            resizeMode="contain"
          />
        </Pressable>
        <View style={styles.brandText}>
          <Text style={styles.brand} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">{APP_NAME}</Text>
          <Text style={styles.tagline}>{SLOGAN}</Text>
        </View>
        <Pressable onPress={() => navigation.navigate('About', { welcome: false })} hitSlop={10} accessibilityLabel={`About ${APP_NAME}`}>
          <Ionicons name="information-circle-outline" size={24} color={colors.textDim} />
        </Pressable>
      </View>

      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          navigation.navigate('Studio');
        }}
        style={({ pressed }) => [styles.hero, pressed && styles.cardPressed]}
      >
        <View style={styles.heroIcon}>
          <Ionicons name="sparkles" size={26} color="#26150A" />
        </View>
        <View style={styles.heroText}>
          <Text style={styles.heroTitle}>Studio</Text>
          <Text style={styles.heroSubtitle}>
            One photo, every tool — edits stack up, then export.
          </Text>
        </View>
        <Ionicons name="arrow-forward" size={22} color="#26150A" />
      </Pressable>

      <InstallCard />

      {projects.length > 0 && (
        <>
          <View style={styles.recentHeader}>
            <Text style={styles.sectionLabel}>RECENT PROJECTS</Text>
            <Pressable onPress={() => navigation.navigate('Projects')} hitSlop={8}>
              <Text style={styles.seeAll}>See all →</Text>
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recentRow}
          >
            {projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                onOpen={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  navigation.navigate('Studio', { projectId: p.id });
                }}
                onDelete={() => confirmDelete(p)}
              />
            ))}
          </ScrollView>
        </>
      )}

      <Text style={styles.sectionLabel}>SINGLE TOOLS</Text>

      <View style={styles.grid}>
        {FEATURES.map((f, index) => (
          <FeatureCard
            key={f.route}
            feature={f}
            wide={index === 0}
            quarter={wide}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              navigation.navigate(f.route);
            }}
          />
        ))}
      </View>

      <Text style={styles.footnote}>
        All editing happens on-device. Your photos never leave your {DEVICE}.
      </Text>
    </ScrollView>
  );
}

function ProjectCard({
  project,
  onOpen,
  onDelete,
}: {
  project: Project;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const date = new Date(project.updatedAt);
  const when = `${date.getMonth() + 1}/${date.getDate()}`;
  // The delete button sits next to the card's own button, not inside it: iOS hides
  // buttons inside other buttons from VoiceOver.
  return (
    <View>
      <Pressable
        onPress={onOpen}
        style={({ pressed }) => [styles.project, pressed && styles.cardPressed]}
      >
        <Image
          source={{ uri: `${project.thumbUri}?v=${project.updatedAt}` }}
          style={styles.projectThumb}
          resizeMode="cover"
        />
        <View style={styles.projectMeta}>
          <Text style={styles.projectName} numberOfLines={1}>
            {project.name}
          </Text>
          <Text style={styles.projectSub}>
            {project.steps === 0 ? 'Unedited' : `${project.steps} edit${project.steps === 1 ? '' : 's'}`} · {when}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel={`Delete project ${project.name}`}
        style={({ pressed }) => [styles.projectDelete, pressed && styles.projectDeletePressed]}
      >
        <View style={styles.projectDeleteIcon}>
          <Ionicons name="trash" size={16} color={colors.surface} />
        </View>
      </Pressable>
    </View>
  );
}

function FeatureCard({
  feature,
  wide,
  quarter,
  onPress,
}: {
  feature: Feature;
  wide?: boolean;
  /** Four cards in a row instead of two. */
  quarter?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        wide ? styles.cardWide : quarter ? styles.cardQuarter : styles.cardHalf,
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
  contentWide: { width: '100%', maxWidth: 960, alignSelf: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: { width: 52, height: 52 },
  brandText: { flex: 1 },
  brand: { color: colors.text, fontSize: font.h1, fontWeight: '800' },
  tagline: { color: colors.accent, fontSize: font.small, fontWeight: '700' },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  seeAll: { color: colors.accent, fontSize: font.small, fontWeight: '700' },
  recentRow: { gap: spacing.md, paddingRight: spacing.lg, paddingVertical: 2 },
  project: {
    width: 150,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  projectThumb: { width: '100%', height: 110, backgroundColor: colors.surfaceAlt },
  // 48 to touch, 28 to see. The padding is the gap to the card's edge plus its border.
  projectDelete: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 48,
    height: 48,
    padding: spacing.xs + 1,
    alignItems: 'flex-end',
  },
  projectDeletePressed: { opacity: 0.7 },
  // Dark enough for the light icon to stay readable on a white picture (8:1).
  projectDeleteIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  projectMeta: { padding: spacing.sm, gap: 2 },
  projectName: { color: colors.text, fontSize: font.small, fontWeight: '700' },
  projectSub: { color: colors.textDim, fontSize: font.tiny },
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
  heroTitle: { color: '#26150A', fontSize: font.h2, fontWeight: '800' },
  heroSubtitle: { color: '#26150A', opacity: 0.8, fontSize: font.small, lineHeight: 18 },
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
  cardQuarter: { width: '22%', flexGrow: 1, minHeight: 132 },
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
