import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Alert } from '../utils/alert';
import {
  ColorMatrix,
  Image as SkiaImage,
  Skia,
  type SkImage,
} from '@shopify/react-native-skia';
import { Canvas } from '../components/PhotoCanvas';

import { ActionBar } from '../components/ActionBar';
import { ApplyBar } from '../components/ApplyBar';
import { EditorLayout } from '../components/EditorLayout';
import { HeaderButton } from '../components/HeaderButton';
import { LabeledSlider } from '../components/LabeledSlider';
import { Panel } from '../components/Panel';
import { PickPrompt } from '../components/PickPrompt';
import { Segmented } from '../components/Segmented';
import { Stage } from '../components/Stage';
import { useEditorSession, type EditableImage } from '../editor/EditorSession';
import { useExport } from '../hooks/useExport';
import { useReleaseImage } from '../hooks/useReleaseImage';
import { usePickedImage } from '../hooks/usePickedImage';
import type { ScreenProps } from '../navigation/types';
import { colors } from '../theme';
import { imageHasTransparency, loadSkImage, saveSurface } from '../utils/skia';
import { makeOffscreen, releaseImage } from '../utils/surface';
import {
  NEUTRAL,
  PRESETS,
  toMatrix,
  type Adjustments,
} from '../utils/colorMatrix';

const PRESET_OPTIONS = PRESETS.map((p) => ({ label: p.label, value: p.key }));

function signed(v: number): string {
  const r = Math.round(v);
  return r > 0 ? `+${r}` : `${r}`;
}

export default function ColorScreen({ navigation, route }: ScreenProps<'Color'>) {
  const studio = route.params?.studio === true;
  const session = useEditorSession();
  const picked = usePickedImage();
  const { fromLibrary, fromCamera } = picked;
  const { busy, save, share, apply } = useExport();

  const image = studio ? session.image : picked.image;

  const [baseImg, setBaseImg] = useState<SkImage | null>(null);
  useReleaseImage(baseImg);
  const [loading, setLoading] = useState(false);
  const [adj, setAdj] = useState<Adjustments>(NEUTRAL);
  const [presetKey, setPresetKey] = useState<string>('none');

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        image && !studio ? (
          <HeaderButton icon="image-outline" label="Replace" onPress={fromLibrary} />
        ) : null,
    });
  }, [navigation, image, studio, fromLibrary]);

  // Reset adjustments synchronously when the source image changes — doing this
  // inside the async decode below would clobber slider input made while loading.
  useEffect(() => {
    setAdj(NEUTRAL);
    setPresetKey('none');
  }, [image?.uri]);

  useEffect(() => {
    let alive = true;
    if (!image) {
      setBaseImg(null);
      return;
    }
    setLoading(true);
    loadSkImage(image.uri)
      .then((img) => {
        if (alive) setBaseImg(img);
        else releaseImage(img);
      })
      .catch((e) => Alert.alert('Could not load image', String(e?.message ?? e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [image]);

  const matrix = useMemo(() => toMatrix(adj), [adj]);

  const updateField = useCallback((field: keyof Adjustments, value: number) => {
    setAdj((a) => ({ ...a, [field]: value }));
    setPresetKey('custom');
  }, []);

  const applyPreset = useCallback((key: string) => {
    const preset = PRESETS.find((p) => p.key === key);
    if (!preset) return;
    setAdj(preset.adj);
    setPresetKey(key);
  }, []);

  const produceResult = useCallback(async (): Promise<EditableImage> => {
    if (!baseImg) throw new Error('Image is not ready yet.');
    const w = baseImg.width();
    const h = baseImg.height();
    const surface = makeOffscreen(w, h);
    if (!surface) throw new Error('Could not allocate a canvas for this image.');
    const canvas = surface.getCanvas();
    const paint = Skia.Paint();
    paint.setColorFilter(Skia.ColorFilter.MakeMatrix(matrix));
    canvas.drawImage(baseImg, 0, 0, paint);
    surface.flush();
    // Preserve transparency (PNG) only when the source really has transparent pixels.
    const fmt = imageHasTransparency(baseImg) ? 'png' : 'jpeg';
    const uri = saveSurface(surface, fmt, 95);
    return { uri, width: w, height: h };
  }, [baseImg, matrix]);

  const produceUri = useCallback(async () => (await produceResult()).uri, [produceResult]);

  const onApply = useCallback(async () => {
    const startedFrom = image?.uri;
    const result = await apply(produceResult);
    if (result && navigation.isFocused()) {
      session.apply(result, startedFrom);
      navigation.goBack();
    }
  }, [apply, produceResult, session, navigation, image]);

  if (!image) {
    return studio ? null : (
      <PickPrompt
        title="Color & filters"
        subtitle="Tune brightness, contrast, saturation and warmth, or tap a one-touch look."
        onLibrary={fromLibrary}
        onCamera={fromCamera}
      />
    );
  }

  return (
    <EditorLayout
      preview={
        <Stage ratio={image.width / image.height}>
          {(size) => {
            if (!baseImg || loading) {
              return (
                <View style={[styles.center, { width: size.width, height: size.height }]}>
                  <ActivityIndicator color={colors.text} />
                </View>
              );
            }
            return (
              <Canvas style={{ width: size.width, height: size.height }}>
                <SkiaImage
                  image={baseImg}
                  x={0}
                  y={0}
                  width={size.width}
                  height={size.height}
                  fit="fill"
                >
                  <ColorMatrix matrix={matrix} />
                </SkiaImage>
              </Canvas>
            );
          }}
        </Stage>
      }
      actionBar={
        studio ? (
          <ApplyBar
            onApply={onApply}
            onCancel={() => navigation.goBack()}
            applying={busy}
            disabled={!baseImg}
          />
        ) : (
          <ActionBar
            onSave={() => save(produceUri)}
            onShare={() => share(produceUri)}
            saving={busy}
            disabled={!baseImg}
            saveLabel="Save"
          />
        )
      }
    >
      <Panel title="Looks">
        <Segmented options={PRESET_OPTIONS} value={presetKey} onChange={applyPreset} scroll />
      </Panel>

      <Panel title="Adjust">
        <LabeledSlider
          label="Brightness"
          value={adj.brightness}
          min={-100}
          max={100}
          format={signed}
          onChange={(v) => updateField('brightness', v)}
          resetTo={0}
        />
        <LabeledSlider
          label="Contrast"
          value={adj.contrast}
          min={-100}
          max={100}
          format={signed}
          onChange={(v) => updateField('contrast', v)}
          resetTo={0}
        />
        <LabeledSlider
          label="Saturation"
          value={adj.saturation}
          min={-100}
          max={100}
          format={signed}
          onChange={(v) => updateField('saturation', v)}
          resetTo={0}
        />
        <LabeledSlider
          label="Warmth"
          value={adj.warmth}
          min={-100}
          max={100}
          format={signed}
          onChange={(v) => updateField('warmth', v)}
          resetTo={0}
        />
      </Panel>
    </EditorLayout>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
