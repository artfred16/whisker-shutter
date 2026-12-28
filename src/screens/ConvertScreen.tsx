import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { ActionBar } from '../components/ActionBar';
import { ApplyBar } from '../components/ApplyBar';
import { EditorLayout } from '../components/EditorLayout';
import { HeaderButton } from '../components/HeaderButton';
import { LabeledSlider } from '../components/LabeledSlider';
import { Panel } from '../components/Panel';
import { PickPrompt } from '../components/PickPrompt';
import { Segmented, type SegmentOption } from '../components/Segmented';
import { Stage } from '../components/Stage';
import { useEditorSession, type EditableImage } from '../editor/EditorSession';
import { useExport } from '../hooks/useExport';
import { usePickedImage } from '../hooks/usePickedImage';
import type { ScreenProps } from '../navigation/types';
import { colors, font, spacing } from '../theme';
import { loadSkImage, saveSkImage, type EncodeFormat } from '../utils/skia';
import { releaseImage } from '../utils/surface';
import { formatBytes } from '../utils/format';

type OutFormat = Exclude<EncodeFormat, never>;
type ImageInfo = EditableImage & { mimeType?: string | null; fileSize?: number | null };

const FORMATS: SegmentOption<OutFormat>[] = [
  { label: 'JPG', value: 'jpeg' },
  { label: 'PNG', value: 'png' },
  { label: 'WEBP', value: 'webp' },
  { label: 'BMP', value: 'bmp' },
];

function sourceFormat(uri: string, mime?: string | null): string {
  if (mime) return mime.replace('image/', '').toUpperCase();
  const ext = uri.split('.').pop()?.split('?')[0];
  return ext ? ext.toUpperCase() : 'IMAGE';
}

export default function ConvertScreen({ navigation, route }: ScreenProps<'Convert'>) {
  const studio = route.params?.studio === true;
  const session = useEditorSession();
  const picked = usePickedImage();
  const { fromLibrary, fromCamera } = picked;
  const { busy, save, share, apply } = useExport();

  const image: ImageInfo | null = studio ? session.image : picked.image;

  const [format, setFormat] = useState<OutFormat>('jpeg');
  const [quality, setQuality] = useState(90);
  const [scale, setScale] = useState(100);

  const lossless = format === 'png' || format === 'bmp';

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        image && !studio ? (
          <HeaderButton icon="image-outline" label="Replace" onPress={fromLibrary} />
        ) : null,
    });
  }, [navigation, image, studio, fromLibrary]);

  const target = useMemo(() => {
    if (!image) return { width: 0, height: 0 };
    return {
      width: Math.max(1, Math.round(image.width * (scale / 100))),
      height: Math.max(1, Math.round(image.height * (scale / 100))),
    };
  }, [image, scale]);

  const produceResult = useCallback(async (): Promise<EditableImage> => {
    if (!image) throw new Error('No image selected.');
    const ctx = ImageManipulator.manipulate(image.uri);
    if (scale < 100) ctx.resize({ width: target.width });
    const rendered = await ctx.renderAsync();

    if (format === 'bmp' || (format === 'webp' && Platform.OS === 'web')) {
      // Skia can't decode HEIC, so route through a native PNG first, then encode with Skia.
      // WEBP takes this route in browsers because Safari can't write it.
      const png = await rendered.saveAsync({ format: SaveFormat.PNG });
      const skImage = await loadSkImage(png.uri);
      const result = { uri: saveSkImage(skImage, format, quality), width: skImage.width(), height: skImage.height() };
      releaseImage(skImage);
      return result;
    }

    const fmt =
      format === 'png'
        ? SaveFormat.PNG
        : format === 'webp'
          ? SaveFormat.WEBP
          : SaveFormat.JPEG;
    const saved = await rendered.saveAsync({
      format: fmt,
      compress: lossless ? 1 : quality / 100,
    });
    return { uri: saved.uri, width: saved.width, height: saved.height };
  }, [image, scale, target.width, format, lossless, quality]);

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

  if (!image) {
    return studio ? null : (
      <PickPrompt
        title="Convert any photo"
        subtitle="Pick a HEIC, JPG or PNG and export it as JPG, PNG, WEBP or BMP."
        onLibrary={fromLibrary}
        onCamera={fromCamera}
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

      <Panel title="Output format">
        <Segmented options={FORMATS} value={format} onChange={setFormat} />
        <Text style={styles.hint}>
          {format === 'bmp'
            ? 'BMP is uncompressed (large files) — great for lossless pipelines.'
            : lossless
              ? 'PNG is lossless — quality is fixed at maximum.'
              : 'JPG/WEBP are lossy — use the quality slider to trade size for detail.'}
        </Text>
      </Panel>

      {!lossless && (
        <Panel title="Quality">
          <LabeledSlider
            label="Compression quality"
            value={quality}
            min={10}
            max={100}
            step={1}
            format={(v) => `${Math.round(v)}%`}
            onChange={setQuality}
            resetTo={90}
          />
        </Panel>
      )}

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
