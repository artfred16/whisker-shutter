import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View, type AlertButton } from 'react-native';

import { colors, font, radius, spacing } from '../theme';
import { useBackHandler } from '../utils/back';

type Dialog = { id: number; title: string; message?: string; buttons: AlertButton[] };

let queue: Dialog[] = [];
let nextId = 1;
let notify: (() => void) | null = null;

/** Shows the app's own dialog, for where the system has none or a too small one. Same as Alert.alert. */
export function showDialog(title: string, message?: string, buttons?: AlertButton[]) {
  queue = [...queue, { id: nextId++, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] }];
  notify?.();
}

/** Draws those dialogs. In App.tsx, once. */
export function DialogHost() {
  const [, refresh] = useState(0);
  useEffect(() => {
    notify = () => refresh((n) => n + 1);
    notify();
    return () => {
      notify = null;
    };
  }, []);

  const dialog: Dialog | undefined = queue[0];

  const close = (button?: AlertButton) => {
    queue = queue.filter((d) => d !== dialog);
    refresh((n) => n + 1);
    button?.onPress?.();
  };
  // Esc and the Back button are the same as Cancel, or as the only button.
  const dismiss = () => {
    if (!dialog) return;
    const cancel = dialog.buttons.find((b) => b.style === 'cancel');
    if (cancel) close(cancel);
    else if (dialog.buttons.length === 1) close(dialog.buttons[0]);
  };
  // On phones the Modal hears Back itself.
  useBackHandler(!!dialog && Platform.OS === 'web', dismiss);
  if (!dialog) return null;

  return (
    <Modal key={dialog.id} transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card} role="alertdialog" aria-label={dialog.title}>
          <Text style={styles.title}>{dialog.title}</Text>
          {!!dialog.message && <Text style={styles.message}>{dialog.message}</Text>}
          <View style={styles.buttons}>
            {dialog.buttons.map((b, i) => (
              <Pressable
                key={`${i}-${b.text}`}
                role="button"
                onPress={() => close(b)}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              >
                <Text style={[styles.label, b.style === 'destructive' && styles.destructive]}>{b.text ?? 'OK'}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.overlay,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    padding: spacing.xl,
    gap: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  title: { color: colors.text, fontSize: font.h3, fontWeight: '800' },
  message: { color: colors.textDim, fontSize: font.body, lineHeight: 21 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  button: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt },
  pressed: { opacity: 0.7 },
  label: { color: colors.accent, fontSize: font.body, fontWeight: '700' },
  destructive: { color: colors.danger },
});
