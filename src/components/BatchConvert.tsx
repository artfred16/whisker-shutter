import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, font, radius, spacing } from '../theme';
import { Alert } from '../utils/alert';
import { useBackHandler } from '../utils/back';
import { PRIVACY_NOTE } from '../utils/cleanCopy';
import { convertPhoto, photoSize } from '../utils/convert';
import { discardBatch, discardFile, keepInFolder, newBatchFolder, type NamedFile } from '../utils/files';
import { findNames, namesAreHidden, openPhoto, saveSeveral, shareSeveral, unreadableReason, type PickedImage } from '../utils/media';
import { outputNames } from '../utils/names';
import type { EncodeFormat } from '../utils/skia';
import { Button } from './Button';
import { EditorLayout } from './EditorLayout';
import { FormatPanels } from './FormatPanels';
import { LabeledSlider } from './LabeledSlider';
import { Panel } from './Panel';
import { Segmented, type SegmentOption } from './Segmented';

type SizeRule = 'scale' | 'side';
const SIZE_RULES: SegmentOption<SizeRule>[] = [
  { label: 'Percent', value: 'scale' },
  { label: 'Longest side', value: 'side' },
];
const SIDES: SegmentOption<string>[] = ['1080', '1600', '2048', '3840'].map((px) => ({ label: px, value: px }));

type Status = 'waiting' | 'working' | 'done' | 'failed';
type Failure = { name: string; reason: string };
type Job = { title: string; done: number; total: number };

type Props = {
  photos: PickedImage[];
  onPhotos: (photos: PickedImage[]) => void;
  format: EncodeFormat;
  onFormat: (format: EncodeFormat) => void;
  quality: number;
  onQuality: (quality: number) => void;
  /** Converting, saving or sharing: other photos can't be picked now. */
  onBusy: (busy: boolean) => void;
  /** How many converted photos are not saved yet: they are gone once this closes. */
  onUnsaved: (count: number) => void;
};

const ROW = 44;
const AWAKE = 'whisker-batch';
export const count = (n: number) => (n === 1 ? '1 photo' : `${n} photos`);
/** Lets the screen draw and Cancel through between photos. */
const breathe = () => new Promise((r) => setTimeout(r, 0));

function listed(names: string[]): string {
  const shown = names.slice(0, 5).join(', ');
  return names.length > 5 ? `${shown} and ${names.length - 5} more` : shown;
}

/** Convert & Resize for several photos: the same settings for all, one photo at a time. */
export function BatchConvert({ photos, onPhotos, format, onFormat, quality, onQuality, onBusy, onUnsaved }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [rule, setRule] = useState<SizeRule>('scale');
  const [scale, setScale] = useState(100);
  const [side, setSide] = useState('2048');

  const [status, setStatus] = useState<Status[]>(() => photos.map(() => 'waiting'));
  const [job, setJob] = useState<Job | null>(null);
  const [result, setResult] = useState<{ files: NamedFile[]; failures: Failure[]; stopped: boolean } | null>(null);
  // Photos that are in the gallery already, so that saving again doesn't make a second copy.
  const [saved, setSaved] = useState<string[]>([]);

  const [askedNames, setAskedNames] = useState(false);

  const stop = useRef(false);
  const closed = useRef(false);
  const folder = useRef<string | null>(null);
  const list = useRef<FlatList<PickedImage>>(null);

  const names = outputNames(photos.map((p) => p.fileName), format);

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      stop.current = true;
      if (folder.current) discardBatch(folder.current);
      onBusy(false);
    };
  }, [onBusy]);

  const cancel = useCallback(() => {
    stop.current = true;
  }, []);
  useBackHandler(job !== null, cancel);

  const left = result?.files.filter((f) => !saved.includes(f.uri)) ?? [];
  const unsaved = left.length;
  useEffect(() => onUnsaved(unsaved), [onUnsaved, unsaved]);

  /** Runs one long task: `step` shows its progress, and is false once the person cancelled it. */
  const run = async (title: string, total: number, task: (step: (done: number) => boolean) => Promise<void>) => {
    stop.current = false;
    onBusy(true);
    setJob({ title, done: 0, total });
    // A phone that goes to sleep stops the app halfway. Some browsers can't keep it awake.
    const awake = activateKeepAwakeAsync(AWAKE).then(() => true, () => false);
    try {
      await breathe();
      await task((done) => {
        if (stop.current) return false;
        setJob({ title, done, total });
        return true;
      });
    } finally {
      void awake.then((on) => (on ? deactivateKeepAwake(AWAKE) : undefined)).catch(() => {});
      if (!closed.current) {
        setJob(null);
        onBusy(false);
      }
    }
  };

  const convert = () =>
    run('Converting', photos.length, async (step) => {
      const files: NamedFile[] = [];
      const failures: Failure[] = [];
      const mark = (i: number, s: Status) => setStatus((all) => all.map((old, k) => (k === i ? s : old)));
      setStatus(photos.map(() => 'waiting'));
      setSaved([]);
      const here = newBatchFolder();
      folder.current = here;

      let stopped = false;
      for (const [i, photo] of photos.entries()) {
        if (!step(i)) {
          stopped = true;
          break;
        }
        mark(i, 'working');
        list.current?.scrollToIndex({ index: i, viewPosition: 0.5 });
        await breathe();
        let reason = unreadableReason(photo);
        let made: string | null = null;
        let opened = photo;
        try {
          if (!photo.uri) throw new Error(reason); // the picker could not read it
          opened = await openPhoto(photo);
          const size = await photoSize(opened);
          const factor = rule === 'scale' ? scale / 100 : Math.min(1, Number(side) / Math.max(size.width, size.height));
          reason = 'This photo could not be converted.';
          made = (
            await convertPhoto(opened.uri, {
              format,
              quality,
              width: factor < 1 ? Math.max(1, Math.round(size.width * factor)) : undefined,
            })
          ).uri;
          files.push(await keepInFolder(made, here, names[i]));
          mark(i, 'done');
        } catch {
          if (made) discardFile(made);
          failures.push({ name: photo.fileName ?? `Photo ${i + 1}`, reason });
          mark(i, 'failed');
        } finally {
          if (opened.uri !== photo.uri) discardFile(opened.uri); // made only to read it
        }
      }
      if (closed.current) {
        discardBatch(here);
        return;
      }
      setResult({ files, failures, stopped });
    });

  const share = (files: NamedFile[]) =>
    run('Preparing', files.length, async (step) => {
      try {
        await shareSeveral(files, step);
      } catch (e) {
        Alert.alert('Could not share', e instanceof Error ? e.message : String(e));
      }
    });

  const save = (files: NamedFile[]) =>
    run('Saving', files.length, async (step) => {
      try {
        const outcome = await saveSeveral(files, step);
        if (!outcome) return;
        setSaved((old) => [...old, ...outcome.saved.map((f) => f.uri)]);
        if (outcome.failed.length) {
          Alert.alert(
            outcome.saved.length ? `Saved ${count(outcome.saved.length)}, not all` : 'Could not save to gallery',
            `Not saved: ${listed(outcome.failed.map((f) => f.name))}.\n\n${outcome.message}`,
            [
              { text: 'OK', style: 'cancel' },
              { text: 'Share instead', onPress: () => void share(outcome.failed) },
            ],
          );
        } else if (outcome.message) {
          Alert.alert('Saved', outcome.message);
        }
      } catch (e) {
        Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
      }
    });

  const keepNames = async () => {
    try {
      const found = await findNames(photos);
      if (!found) return;
      setAskedNames(true);
      onPhotos(found);
      if (namesAreHidden(found)) Alert.alert('Some names were not found', 'Those photos keep the number Android gave them.');
    } catch (e) {
      Alert.alert('Could not find the names', e instanceof Error ? e.message : String(e));
    }
  };

  const changeSettings = () => {
    if (!unsaved) return startOver();
    Alert.alert('Change settings without saving?', `${count(unsaved)} ${unsaved === 1 ? 'is' : 'are'} converted but not saved yet, and will be converted again. Your original photos are not changed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Change settings', style: 'destructive', onPress: startOver },
    ]);
  };

  const startOver = () => {
    if (folder.current) discardBatch(folder.current);
    folder.current = null;
    setResult(null);
    setStatus(photos.map(() => 'waiting'));
  };

  return (
    <EditorLayout
      previewHeight={Math.min(photos.length * ROW, height * 0.4)}
      preview={
        <FlatList
          ref={list}
          data={photos}
          keyExtractor={(p, i) => `${i}-${p.uri}`}
          getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
          contentContainerStyle={styles.list}
          extraData={[status, names]}
          renderItem={({ item, index }) => (
            <PhotoRow from={item.fileName ?? `Photo ${index + 1}`} to={names[index]} status={status[index]} />
          )}
        />
      }
      actionBar={
        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Text style={styles.note}>{PRIVACY_NOTE}</Text>
          {job ? (
            <Button title="Cancel" icon="close" variant="secondary" onPress={cancel} fullWidth />
          ) : !result ? (
            <Button title={`Convert ${count(photos.length)}`} icon="swap-horizontal" onPress={convert} fullWidth />
          ) : result.files.length ? (
            <View style={styles.buttons}>
              <View style={styles.share}>
                <Button title="Share" icon="share-outline" variant="secondary" onPress={() => share(result.files)} fullWidth />
              </View>
              <View style={styles.save}>
                <Button
                  title={left.length ? `Save ${count(left.length)}` : 'Saved'}
                  icon={left.length ? 'download-outline' : 'checkmark'}
                  onPress={() => save(left)}
                  disabled={!left.length}
                  fullWidth
                />
              </View>
            </View>
          ) : (
            <Button title="Change settings" icon="options-outline" onPress={changeSettings} fullWidth />
          )}
        </View>
      }
    >
      {job ? (
        <Panel title={job.title}>
          <Text style={styles.big} accessibilityLiveRegion="polite">
            {Math.min(job.done + 1, job.total)} of {count(job.total)}
          </Text>
          <View
            style={styles.track}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={job.title}
            accessibilityValue={{ min: 0, max: job.total, now: job.done }}
          >
            <View style={[styles.bar100, { width: `${(100 * job.done) / job.total}%` }]} />
          </View>
          <Text style={styles.hint}>Your original photos are not changed. Keep the app open until this is done.</Text>
        </Panel>
      ) : result ? (
        <Panel title="Result">
          <Text style={styles.big} accessibilityLiveRegion="polite">
            {result.stopped ? 'Stopped. ' : ''}
            {result.files.length} of {count(photos.length)} converted
          </Text>
          {result.failures.length > 0 && (
            <View style={styles.failures}>
              <Text style={styles.failTitle}>{count(result.failures.length)} failed:</Text>
              {result.failures.map((f, i) => (
                <Text key={i} style={styles.hint}>
                  <Text style={styles.failName}>{f.name}</Text>: {f.reason}
                </Text>
              ))}
            </View>
          )}
          {result.files.length > 0 && (
            <Button title="Change settings" icon="options-outline" variant="ghost" onPress={changeSettings} fullWidth />
          )}
        </Panel>
      ) : (
        <>
          {!askedNames && namesAreHidden(photos) && (
            <Panel title="File names">
              <Text style={styles.hint}>
                Android gives picked photos a number instead of their name. Allow access to your photos to keep the
                original names. Nothing is uploaded.
              </Text>
              <Button title="Keep original names" icon="text-outline" variant="secondary" onPress={keepNames} fullWidth />
            </Panel>
          )}
          <FormatPanels format={format} onFormat={onFormat} quality={quality} onQuality={onQuality} />
          <Panel title="Resize">
            <Segmented options={SIZE_RULES} value={rule} onChange={setRule} />
            {rule === 'scale' ? (
              <LabeledSlider
                label="Scale"
                value={scale}
                min={10}
                max={100}
                step={5}
                format={(v) => `${Math.round(v)}%`}
                onChange={setScale}
                resetTo={100}
              />
            ) : (
              <Segmented options={SIDES} value={side} onChange={setSide} />
            )}
            <Text style={styles.hint}>
              {rule === 'side'
                ? `The longest side becomes ${side}px. Smaller photos keep their size.`
                : scale < 100
                  ? `Every photo becomes ${Math.round(scale)}% of its size.`
                  : 'Every photo keeps its size.'}
            </Text>
          </Panel>
        </>
      )}
    </EditorLayout>
  );
}

const STATUS_ICON = {
  waiting: { name: 'image-outline', color: colors.textFaint },
  done: { name: 'checkmark-circle', color: colors.success },
  failed: { name: 'alert-circle', color: colors.danger },
} as const;

function PhotoRow({ from, to, status }: { from: string; to: string; status: Status }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${from}, ${status === 'waiting' ? `becomes ${to}` : status}`}>
      {status === 'working' ? (
        <ActivityIndicator size="small" color={colors.accent} style={styles.rowIcon} />
      ) : (
        <Ionicons name={STATUS_ICON[status].name} size={20} color={STATUS_ICON[status].color} style={styles.rowIcon} />
      )}
      <Text style={styles.from} numberOfLines={1} ellipsizeMode="middle">{from}</Text>
      <Ionicons name="arrow-forward" size={14} color={colors.textFaint} />
      <Text style={styles.to} numberOfLines={1} ellipsizeMode="middle">{to}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.lg },
  row: {
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowIcon: { width: 20 },
  from: { flex: 1, color: colors.textDim, fontSize: font.small },
  to: { flex: 1, color: colors.text, fontSize: font.small, fontWeight: '700' },
  bar: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  note: { textAlign: 'center', color: colors.textDim, fontSize: font.tiny },
  buttons: { flexDirection: 'row', gap: spacing.md },
  share: { flex: 1 },
  save: { flex: 1.4 },
  big: { color: colors.text, fontSize: font.h3, fontWeight: '700' },
  hint: { color: colors.textDim, fontSize: font.small, lineHeight: 18 },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  bar100: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.primary },
  failures: { gap: spacing.xs },
  failTitle: { color: colors.danger, fontSize: font.small, fontWeight: '700' },
  failName: { color: colors.text, fontWeight: '700' },
});
