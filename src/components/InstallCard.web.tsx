import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { APP_NAME } from '../brand';
import { colors, font, radius, spacing } from '../theme';
import { installSteps } from '../utils/installSteps';

const CLOSED_KEY = 'whisker-shutter:install-card-closed';

function wasClosed(): boolean {
  try {
    return localStorage.getItem(CLOSED_KEY) !== null;
  } catch {
    return true; // storage blocked: it would come back on every visit
  }
}

const steps = installSteps({
  userAgent: navigator.userAgent,
  maxTouchPoints: navigator.maxTouchPoints,
  standalone:
    (navigator as { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches,
});

/** How to add the web version to the Home Screen. Phones and tablets only, until it is closed. */
export default function InstallCard() {
  const [open, setOpen] = useState(() => steps !== null && !wasClosed());
  if (!open) return null;

  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(CLOSED_KEY, '1');
    } catch {
      // worst case it shows again next visit
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Keep {APP_NAME} on your Home Screen
        </Text>
        <Pressable
          onPress={close}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close Home Screen tip"
        >
          <Ionicons name="close" size={20} color={colors.textDim} />
        </Pressable>
      </View>
      <Text style={styles.text}>It opens full screen, and also without internet after the first time.</Text>
      {steps === 'apple' ? (
        <>
          <Step n={1} hint="Don’t see it? Tap ••• first.">
            Tap <Text style={styles.bold}>Share</Text>{' '}
            <Ionicons name="share-outline" size={17} color={colors.accent} />
          </Step>
          <Step n={2} hint="You may need to scroll down.">
            Tap <Text style={styles.bold}>Add to Home Screen</Text>
          </Step>
        </>
      ) : (
        <>
          <Step n={1}>
            Open your browser’s menu <Ionicons name="ellipsis-vertical" size={15} color={colors.accent} />
          </Step>
          <Step n={2} hint="Some browsers call it Install.">
            Tap <Text style={styles.bold}>Add to Home screen</Text>
          </Step>
        </>
      )}
    </View>
  );
}

function Step({ n, hint, children }: { n: number; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.step}>
      <View style={styles.number}>
        <Text style={styles.numberText}>{n}</Text>
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepText}>{children}</Text>
        {hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  title: { flex: 1, color: colors.text, fontSize: font.body, fontWeight: '800' },
  text: { color: colors.textDim, fontSize: font.small, lineHeight: 18 },
  step: { flexDirection: 'row', gap: spacing.md },
  number: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: { color: colors.accent, fontSize: font.small, fontWeight: '800' },
  stepBody: { flex: 1 },
  stepText: { color: colors.text, fontSize: font.body, lineHeight: 24 },
  bold: { fontWeight: '700' },
  hint: { color: colors.textDim, fontSize: font.small },
});
