import { usePreventRemove } from '@react-navigation/native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';

import { ActionBar } from '../components/ActionBar';
import { ApplyBar } from '../components/ApplyBar';
import { BatchConvert, count } from '../components/BatchConvert';
import { EditorLayout } from '../components/EditorLayout';
import { HeaderButton } from '../components/HeaderButton';
import { FormatPanels } from '../components/FormatPanels';
import { LabeledSlider } from '../components/LabeledSlider';
import { Panel } from '../components/Panel';
import { PickPrompt } from '../components/PickPrompt';
import { Stage } from '../components/Stage';
import { useEditorSession, type EditableImage } from '../editor/EditorSession';
import { useExport } from '../hooks/useExport';
import { usePickedImage } from '../hooks/usePickedImage';
import type { ScreenProps } from '../navigation/types';
import { colors, font, spacing } from '../theme';
import { Alert } from '../utils/alert';
import { convertPhoto } from '../utils/convert';
import { formatBytes } from '../utils/format';
import { openPhoto, pickSeveralFromLibrary, unreadableReason, type PickedImage } from '../utils/media';
import type { EncodeFormat } from '../utils/skia';

type ImageInfo = EditableImage & { mimeType?: string | null; fileSize?: number | null };

function sourceFormat(uri: string, mime?: string | null): string {
  if (mime) return mime.replace('image/', '').toUpperCase();
  const ext = uri.split('.').pop()?.split('?')[0];
  return ext ? ext.toUpperCase() : 'IMAGE';
}

export default function ConvertScreen({ navigation, route }: ScreenProps<'Convert'>) {
  const studio = route.params?.studio === true;
  const session = useEditorSession();
  const picked = usePickedImage();
  const { fromLibrary, fromCamera, setImage } = picked;
  const [batch, setBatch] = useState<PickedImage[] | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(0);
  const [batchId, setBatchId] = useState(0); // a new choice of photos starts from the beginning
  const { busy, save, share, apply } = useExport();

  const image: ImageInfo | null = studio ? session.image : picked.image;

  const [format, setFormat] = useState<EncodeFormat>('jpeg');
  const [quality, setQuality] = useState(90);
  const [scale, setScale] = useState(100);

  const lost = `${count(unsaved)} ${unsaved === 1 ? 'is' : 'are'} converted but not saved yet, and will be deleted. Your original photos are not changed.`;

  // The back button, a swipe back and the browser's Back all come here.
  const wouldLose = batch !== null && (batchBusy || unsaved > 0);
  usePreventRemove(wouldLose, ({ data }) => {
    Alert.alert(
      batchBusy ? 'Stop and leave?' : 'Leave without saving?',
      batchBusy ? 'The app is still busy. Converted photos that are not saved yet will be deleted. Your original photos are not changed.' : lost,
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Leave', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
      ],
    );
  });
  // Closing or reloading the browser tab would lose them too.
  useEffect(() => {
    if (Platform.OS !== 'web' || !wouldLose) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [wouldLose]);

  const fromLibrarySeveral = useCallback(async () => {
    const photos = await pickSeveralFromLibrary();
    if (!photos) return;
    // One photo is edited on its own, as always.
    if (photos.length > 1) {
      setBatchId((id) => id + 1);
      setUnsaved(0);
      setBatch(photos);
      return;
    }
    try {
      setImage(await openPhoto(photos[0]));
      setBatch(null);
    } catch {
      Alert.alert('Could not open this photo', unreadableReason(photos[0]));
    }
  }, [setImage]);

  const replaceSeveral = useCallback(() => {
    if (!unsaved) return fromLibrarySeveral();
    Alert.alert('Replace without saving?', lost, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Replace', style: 'destructive', onPress: () => void fromLibrarySeveral() },
    ]);
  }, [unsaved, lost, fromLibrarySeveral]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        batch ? (
          batchBusy ? null : <HeaderButton icon="images-outline" label="Replace" onPress={replaceSeveral} />
        ) : image && !studio ? (
          <HeaderButton icon="image-outline" label="Replace" onPress={fromLibrary} />
        ) : null,
    });
  }, [navigation, image, studio, fromLibrary, batch, batchBusy, replaceSeveral]);

  const target = useMemo(() => {
    if (!image) return { width: 0, height: 0 };
    return {
      width: Math.max(1, Math.round(image.width * (scale / 100))),
      height: Math.max(1, Math.round(image.height * (scale / 100))),
    };
  }, [image, scale]);

  const produceResult = useCallback(async (): Promise<EditableImage> => {
    if (!image) throw new Error('No image selected.');
    return convertPhoto(image.uri, { format, quality, width: scale < 100 ? target.width : undefined });
  }, [image, scale, target.width, format, quality]);

  const produceUri = useCallback(async () => (await produceResult()).uri, [produceResult]);

  const onApply = useCallback(async () => {
    const startedFrom = image?.uri;
    const result = await apply(produceResult);
    // Only commit if the user is still on this screen and hasn't started a new
    // session in the meantime (fromUri guard drops stale cross-session commits).
    if (result && navigation.isFocused()) {
      session.apply(result, startedFrom);
      navigation.goBack();
    }
  }, [apply, produceResult, session, navigation, image]);

  if (batch) {
    return (
      <BatchConvert
        key={batchId}
        photos={batch}
        onPhotos={setBatch}
        format={format}
        onFormat={setFormat}
        quality={quality}
        onQuality={setQuality}
        onBusy={setBatchBusy}
        onUnsaved={setUnsaved}
      />
    );
  }

  if (!image) {
    return studio ? null : (
      <PickPrompt
        title="Convert any photo"
        subtitle="Pick a HEIC, JPG or PNG and export it as JPG, PNG, WEBP or BMP."
        onLibrary={fromLibrary}
        onCamera={fromCamera}
        onSeveral={fromLibrarySeveral}
      />
    );
  }

  return (
    <EditorLayout
      preview={
        <Stage ratio={image.width / image.height}>
          {(size) => (
            <Image
              source={{ uri: image.uri }}
              style={{ width: size.width, height: size.height }}
              resizeMode="contain"
            />
          )}
        </Stage>
      }
      actionBar={
        studio ? (
          <ApplyBar onApply={onApply} onCancel={() => navigation.goBack()} applying={busy} />
        ) : (
          <ActionBar
            onSave={() => save(produceUri)}
            onShare={() => share(produceUri)}
            saving={busy}
            saveLabel="Convert & Save"
          />
        )
      }
    >
      <Panel title="Source">
        <View style={styles.infoRow}>
          <Info label="Format" value={sourceFormat(image.uri, image.mimeType)} />
          <Info label="Size" value={`${image.width}×${image.height}`} />
          <Info label="File" value={formatBytes(image.fileSize)} />
        </View>
      </Panel>

      <FormatPanels format={format} onFormat={setFormat} quality={quality} onQuality={setQuality} />

      <Panel title="Resize">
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
        <Text style={styles.hint}>
          Output size: {target.width}×{target.height}px
        </Text>
      </Panel>
    </EditorLayout>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.info}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  infoRow: { flexDirection: 'row', justifyContent: 'space-between' },
  info: { gap: 2 },
  infoLabel: {
    color: colors.textFaint,
    fontSize: font.tiny,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  infoValue: { color: colors.text, fontSize: font.body, fontWeight: '700' },
  hint: { color: colors.textDim, fontSize: font.small, lineHeight: 18 },
});
