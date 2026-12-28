import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCallback, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Alert } from '../utils/alert';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import {
  deleteProject,
  duplicateProject,
  listProjects,
  renameProject,
  type Project,
} from '../editor/projectStore';
import type { ScreenProps } from '../navigation/types';
import { colors, font, radius, spacing } from '../theme';

export default function ProjectsScreen({ navigation }: ScreenProps<'Projects'>) {
  const insets = useSafeAreaInsets();
  const [projects, setProjects] = useState<Project[]>([]);
  const [renaming, setRenaming] = useState<Project | null>(null);
  const [nameDraft, setNameDraft] = useState('');

  const refresh = useCallback(async () => {
    setProjects(await listProjects());
  }, []);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      listProjects()
        .then((l) => alive && setProjects(l))
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []),
  );

  const open = (p: Project) => {
    Haptics.selectionAsync().catch(() => {});
    navigation.navigate('Studio', { projectId: p.id });
  };

  const startRename = (p: Project) => {
    setNameDraft(p.name);
    setRenaming(p);
  };

  const saveRename = async () => {
    if (renaming) await renameProject(renaming.id, nameDraft);
    setRenaming(null);
    await refresh();
  };

  const confirmDelete = (p: Project) => {
    Alert.alert('Delete project?', `“${p.name}” will be permanently removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteProject(p.id);
          await refresh();
        },
      },
    ]);
  };

  const showActions = (p: Project) => {
    Alert.alert(p.name, undefined, [
      { text: 'Open', onPress: () => open(p) },
      { text: 'Rename', onPress: () => startRename(p) },
      {
        text: 'Duplicate',
        onPress: async () => {
          try {
            await duplicateProject(p.id);
            await refresh();
          } catch (e) {
            Alert.alert('Could not duplicate', e instanceof Error ? e.message : String(e));
          }
        },
      },
      { text: 'Delete', style: 'destructive', onPress: () => confirmDelete(p) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  if (projects.length === 0) {
    return (
      <View style={[styles.root, styles.empty]}>
        <Ionicons name="folder-open-outline" size={44} color={colors.textFaint} />
        <Text style={styles.emptyTitle}>No projects yet</Text>
        <Text style={styles.emptySub}>Projects you save from the Studio show up here.</Text>
        <Button title="New project" icon="sparkles" onPress={() => navigation.navigate('Studio')} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.grid}>
          {projects.map((p) => {
            const d = new Date(p.updatedAt);
            return (
              <Pressable
                key={p.id}
                onPress={() => open(p)}
                onLongPress={() => showActions(p)}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <Image
                  source={{ uri: `${p.thumbUri}?v=${p.updatedAt}` }}
                  style={styles.thumb}
                  resizeMode="cover"
                />
                <Pressable onPress={() => showActions(p)} hitSlop={8} style={styles.menuBtn}>
                  <Ionicons name="ellipsis-horizontal" size={16} color={colors.text} />
                </Pressable>
                <View style={styles.meta}>
                  <Text style={styles.name} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.sub}>
                    {p.steps === 0 ? 'Unedited' : `${p.steps} edit${p.steps === 1 ? '' : 's'}`} ·{' '}
                    {`${d.getMonth() + 1}/${d.getDate()}/${`${d.getFullYear()}`.slice(2)}`}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <Modal
        visible={!!renaming}
        transparent
        animationType="fade"
        onRequestClose={() => setRenaming(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rename project</Text>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder="Project name"
              placeholderTextColor={colors.textFaint}
              style={styles.modalInput}
              autoFocus
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={saveRename}
            />
            <View style={styles.modalActions}>
              <View style={styles.grow}>
                <Button title="Cancel" variant="ghost" onPress={() => setRenaming(null)} fullWidth />
              </View>
              <View style={styles.grow}>
                <Button title="Save" onPress={saveRename} disabled={!nameDraft.trim()} fullWidth />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg },
  empty: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  emptyTitle: { color: colors.text, fontSize: font.h3, fontWeight: '700' },
  emptySub: { color: colors.textDim, fontSize: font.small, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  card: {
    width: '47.5%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.85 },
  thumb: { width: '100%', height: 130, backgroundColor: colors.surfaceAlt },
  menuBtn: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { padding: spacing.sm, gap: 2 },
  name: { color: colors.text, fontSize: font.small, fontWeight: '700' },
  sub: { color: colors.textDim, fontSize: font.tiny },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalTitle: { color: colors.text, fontSize: font.h3, fontWeight: '700' },
  modalInput: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: font.body,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalActions: { flexDirection: 'row', gap: spacing.md },
  grow: { flex: 1 },
});
