import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../utils/alert';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import {
  Image as SkiaImage,
  Group,
  Path as SkiaPath,
  type SkImage,
} from '@shopify/react-native-skia';
import { Canvas } from '../components/PhotoCanvas';

import { ActionBar } from '../components/ActionBar';
import { ApplyBar } from '../components/ApplyBar';
import { Button } from '../components/Button';
import { EditorLayout } from '../components/EditorLayout';
import { HeaderButton } from '../components/HeaderButton';
import { LabeledSlider } from '../components/LabeledSlider';
import { Panel } from '../components/Panel';
import { PickPrompt } from '../components/PickPrompt';
import { Segmented, type SegmentOption } from '../components/Segmented';
import { Stage } from '../components/Stage';
import { useEditorSession, type EditableImage } from '../editor/EditorSession';
import { useExport } from '../hooks/useExport';
import { releaseImage } from '../utils/surface';
import { useReleaseImage } from '../hooks/useReleaseImage';
import { usePickedImage } from '../hooks/usePickedImage';
import type { ScreenProps } from '../navigation/types';
import { colors, font, radius, spacing } from '../theme';
import type { Size } from '../utils/geometry';
import { colorLabel } from '../utils/color';
import { loadSkImage } from '../utils/skia';
import {
  buildMaskClip,
  buildPath,
  makeEffectImage,
  makeEffectPreview,
  scaleStrokes,
  renderRetouch,
  type BrushEffect,
  type Stroke,
} from '../utils/retouch';

type Tool = 'region' | 'pen';

const TOOL_OPTIONS: SegmentOption<Tool>[] = [
  { label: 'Hide area', value: 'region' },
  { label: 'Draw', value: 'pen' },
];
const EFFECT_OPTIONS: SegmentOption<BrushEffect>[] = [
  { label: 'Blur', value: 'blur' },
  { label: 'Pixelate', value: 'pixelate' },
];
const PEN_COLORS = ['#FF5D5D', '#FFBE4F', '#3ECF8E', '#4F8CFF', '#B98CFF', '#FFFFFF', '#111111'];

export default function RetouchScreen({ navigation, route }: ScreenProps<'Retouch'>) {
  const studio = route.params?.studio === true;
  const session = useEditorSession();
  const picked = usePickedImage();
  const { fromLibrary, fromCamera } = picked;
  const { busy, save, share, apply } = useExport();

  const image = studio ? session.image : picked.image;

  const [baseImg, setBaseImg] = useState<SkImage | null>(null);
  useReleaseImage(baseImg);
  const [loading, setLoading] = useState(false);

  const [tool, setTool] = useState<Tool>('region');
  const [effect, setEffect] = useState<BrushEffect>('blur');
  const [strength, setStrength] = useState(55);
  const [brush, setBrush] = useState(24);
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);

  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [current, setCurrent] = useState<Stroke | null>(null);

  const frameRef = useRef<Size>({ width: 0, height: 0 });
  const currentRef = useRef<Stroke | null>(null);
  const toolRef = useRef(tool);
  const brushRef = useRef(brush);
  const colorRef = useRef(penColor);
  toolRef.current = tool;
  brushRef.current = brush;
  colorRef.current = penColor;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        image && !studio ? (
          <HeaderButton icon="image-outline" label="Replace" onPress={fromLibrary} />
        ) : null,
    });
  }, [navigation, image, studio, fromLibrary]);

  useEffect(() => {
    let alive = true;
    if (!image) {
      setBaseImg(null);
      return;
    }
    setLoading(true);
    loadSkImage(image.uri)
      .then((img) => {
        if (!alive) {
          releaseImage(img);
          return;
        }
        setBaseImg(img);
        setStrokes([]);
        setCurrent(null);
      })
      .catch((e) => Alert.alert('Could not load image', String(e?.message ?? e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [image]);

  // Map the 0..100 strength slider to a blur sigma or a pixel block size.
  const amount = useMemo(
    () => (effect === 'blur' ? 4 + (strength / 100) * 40 : 6 + (strength / 100) * 54),
    [effect, strength],
  );
  const effImg = useMemo(
    () => (baseImg ? makeEffectPreview(baseImg, effect, amount) : null),
    [baseImg, effect, amount],
  );
  useReleaseImage(effImg);

  // Strokes are kept in on-screen pixels, so they follow the preview's size.
  const rescale = useCallback((by: number) => setStrokes((s) => scaleStrokes(s, by)), []);

  const startStroke = useCallback((x: number, y: number) => {
    const st: Stroke = {
      kind: toolRef.current === 'pen' ? 'pen' : 'mask',
      points: [{ x, y }],
      width: brushRef.current,
      color: colorRef.current,
    };
    currentRef.current = st;
    setCurrent(st);
  }, []);
  const appendStroke = useCallback((x: number, y: number) => {
    const c = currentRef.current;
    if (!c) return;
    const st = { ...c, points: [...c.points, { x, y }] };
    currentRef.current = st;
    setCurrent(st);
  }, []);
  const endStroke = useCallback(() => {
    const c = currentRef.current;
    currentRef.current = null;
    if (c && c.points.length > 0) setStrokes((s) => [...s, c]);
    setCurrent(null);
  }, []);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((e) => runOnJS(startStroke)(e.x, e.y))
        .onUpdate((e) => runOnJS(appendStroke)(e.x, e.y))
        .onFinalize(() => runOnJS(endStroke)()),
    [startStroke, appendStroke, endStroke],
  );

  const produceResult = useCallback(async (): Promise<EditableImage> => {
    if (!baseImg) throw new Error('Image is not ready yet.');
    const frame = frameRef.current;
    if (frame.width < 1) throw new Error('Image is not ready yet.');
    const all = current ? [...strokes, current] : strokes;
    if (all.length === 0) throw new Error('Draw on the image first.');
    const finalEff = makeEffectImage(baseImg, effect, amount);
    const uri = renderRetouch(baseImg, finalEff, frame, all);
    releaseImage(finalEff);
    return { uri, width: baseImg.width(), height: baseImg.height() };
  }, [baseImg, effect, amount, strokes, current]);

  const produceUri = useCallback(async () => (await produceResult()).uri, [produceResult]);

  const onApply = useCallback(async () => {
    const startedFrom = image?.uri;
    const result = await apply(produceResult);
    if (result && navigation.isFocused()) {
      session.apply(result, startedFrom);
      navigation.goBack();
    }
  }, [apply, produceResult, session, navigation, image]);

  const hasStrokes = strokes.length > 0 || current !== null;

  if (!image) {
    return studio ? null : (
      <PickPrompt
        title="Blur & mark up"
        subtitle="Hide sensitive details with a blur/pixelate brush, or draw on top of your photo."
        onLibrary={fromLibrary}
        onCamera={fromCamera}
      />
    );
  }

  const allStrokes = current ? [...strokes, current] : strokes;
  const maskStrokes = allStrokes.filter((s) => s.kind === 'mask');
  const penStrokes = allStrokes.filter((s) => s.kind === 'pen');

  return (
    <EditorLayout
      preview={
        <Stage ratio={image.width / image.height} onResize={rescale}>
          {(size) => {
            frameRef.current = size;
            const dw = size.width;
            const dh = size.height;
            if (!baseImg || loading) {
              return (
                <View style={[styles.center, { width: dw, height: dh }]}>
                  <ActivityIndicator color={colors.text} />
                </View>
              );
            }
            return (
              <GestureDetector gesture={pan}>
                <View style={{ width: dw, height: dh }}>
                  <Canvas style={{ width: dw, height: dh }}>
                    <SkiaImage image={baseImg} x={0} y={0} width={dw} height={dh} fit="fill" />
                    {maskStrokes.length > 0 && effImg && (
                      <Group clip={buildMaskClip(maskStrokes)}>
                        <SkiaImage image={effImg} x={0} y={0} width={dw} height={dh} fit="fill" />
                      </Group>
                    )}
                    {penStrokes.map((st, i) => (
                      <SkiaPath
                        key={`p${i}`}
                        path={buildPath(st.points)}
                        style="stroke"
                        strokeWidth={st.width}
                        strokeCap="round"
                        strokeJoin="round"
                        color={st.color}
                      />
                    ))}
                  </Canvas>
                </View>
              </GestureDetector>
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
            disabled={!hasStrokes}
          />
        ) : (
          <ActionBar
            onSave={() => save(produceUri)}
            onShare={() => share(produceUri)}
            saving={busy}
            disabled={!hasStrokes}
            saveLabel="Save"
          />
        )
      }
    >
      <Panel title="Tool">
        <Segmented options={TOOL_OPTIONS} value={tool} onChange={setTool} />
        <Text style={styles.hint}>
          {tool === 'region'
            ? 'Paint over faces, text or anything you want to hide.'
            : 'Draw freehand annotations on top of the photo.'}
        </Text>
      </Panel>

      {tool === 'region' ? (
        <Panel title="Hide effect">
          <Segmented options={EFFECT_OPTIONS} value={effect} onChange={setEffect} />
          <LabeledSlider
            label={effect === 'blur' ? 'Blur strength' : 'Pixel size'}
            value={strength}
            min={0}
            max={100}
            format={(v) => `${Math.round(v)}%`}
            onChange={setStrength}
            resetTo={55}
          />
          <LabeledSlider
            label="Brush size"
            value={brush}
            min={10}
            max={90}
            format={(v) => `${Math.round(v)}px`}
            onChange={setBrush}
            resetTo={24}
          />
        </Panel>
      ) : (
        <Panel title="Pen">
          <View style={styles.swatchRow}>
            {PEN_COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setPenColor(c)}
                accessibilityRole="button"
                accessibilityLabel={colorLabel(c)}
                style={[
                  styles.swatch,
                  { backgroundColor: c },
                  penColor === c && styles.swatchActive,
                ]}
              />
            ))}
          </View>
          <LabeledSlider
            label="Brush size"
            value={brush}
            min={4}
            max={60}
            format={(v) => `${Math.round(v)}px`}
            onChange={setBrush}
            resetTo={20}
          />
        </Panel>
      )}

      <View style={styles.rowButtons}>
        <View style={styles.grow}>
          <Button
            title="Undo"
            icon="arrow-undo-outline"
            variant="secondary"
            onPress={() => setStrokes((s) => s.slice(0, -1))}
            disabled={strokes.length === 0}
            fullWidth
          />
        </View>
        <View style={styles.grow}>
          <Button
            title="Clear"
            icon="trash-outline"
            variant="ghost"
            onPress={() => {
              currentRef.current = null;
              setCurrent(null);
              setStrokes([]);
            }}
            disabled={!hasStrokes}
            fullWidth
          />
        </View>
      </View>
    </EditorLayout>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  hint: { color: colors.textDim, fontSize: font.small, lineHeight: 18 },
  swatchRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: { borderColor: colors.text, transform: [{ scale: 1.1 }] },
  rowButtons: { flexDirection: 'row', gap: spacing.md },
  grow: { flex: 1 },
});
