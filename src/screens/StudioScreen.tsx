import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image as RNImage,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  Canvas,
  ColorMatrix,
  Group,
  Image as SkiaImage,
  Mask,
  Path as SkiaPath,
  Skia,
  Text as SkiaText,
  matchFont,
  type SkImage,
} from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { Button } from '../components/Button';
import { CropOverlay, type CropOverlayHandle } from '../components/CropOverlay';
import { LabeledSlider } from '../components/LabeledSlider';
import { PickPrompt } from '../components/PickPrompt';
import { Segmented, type SegmentOption } from '../components/Segmented';
import { EditorTopBar } from '../components/editor/EditorTopBar';
import { ToolBar, type ToolId } from '../components/editor/ToolBar';
import { ToolSheet } from '../components/editor/ToolSheet';
import { ZoomPan } from '../components/editor/ZoomPan';
import { useEditorSession, type EditableImage } from '../editor/EditorSession';
import { useExport } from '../hooks/useExport';
import type { ScreenProps } from '../navigation/types';
import { colors, font, radius, spacing } from '../theme';
import { clamp, fitContain, type Size } from '../utils/geometry';
import { pickFromCamera, pickFromLibrary } from '../utils/media';
import { loadSkImage, saveSkImage, type EncodeFormat } from '../utils/skia';
import { NEUTRAL, PRESETS, toMatrix, type Adjustments } from '../utils/colorMatrix';
import {
  buildPath,
  makeEffectImage,
  renderRetouch,
  type BrushEffect,
  type Stroke,
} from '../utils/retouch';

// ---- constants shared with the individual tool screens ----
type HPos = 'left' | 'center' | 'right';
type VPos = 'top' | 'middle' | 'bottom';
type RatioKey = 'free' | 'orig' | '1' | '45' | '34' | '43' | '169' | '916';
type OutFormat = Exclude<EncodeFormat, never>;

const RATIO_VALUE: Record<Exclude<RatioKey, 'free' | 'orig'>, number> = {
  '1': 1, '45': 4 / 5, '34': 3 / 4, '43': 4 / 3, '169': 16 / 9, '916': 9 / 16,
};
const RATIO_OPTIONS: SegmentOption<RatioKey>[] = [
  { label: 'Free', value: 'free' }, { label: 'Original', value: 'orig' },
  { label: '1:1', value: '1' }, { label: '4:5', value: '45' }, { label: '3:4', value: '34' },
  { label: '4:3', value: '43' }, { label: '16:9', value: '169' }, { label: '9:16', value: '916' },
];
const FORMAT_OPTIONS: SegmentOption<OutFormat>[] = [
  { label: 'JPG', value: 'jpeg' }, { label: 'PNG', value: 'png' },
  { label: 'WEBP', value: 'webp' }, { label: 'BMP', value: 'bmp' },
];
const BRUSH_TOOL_OPTIONS: SegmentOption<'region' | 'pen'>[] = [
  { label: 'Hide area', value: 'region' }, { label: 'Draw', value: 'pen' },
];
const EFFECT_OPTIONS: SegmentOption<BrushEffect>[] = [
  { label: 'Blur', value: 'blur' }, { label: 'Pixelate', value: 'pixelate' },
];
const TEXT_MODE_OPTIONS: SegmentOption<'text' | 'logo'>[] = [
  { label: 'Text', value: 'text' }, { label: 'Logo', value: 'logo' },
];
const PRESET_OPTIONS = PRESETS.map((p) => ({ label: p.label, value: p.key }));
const PEN_COLORS = ['#FF5D5D', '#FFBE4F', '#3ECF8E', '#4F8CFF', '#B98CFF', '#FFFFFF', '#111111'];
const TEXT_COLORS = ['#FFFFFF', '#111111', '#FF5D5D', '#FFBE4F', '#3ECF8E', '#4F8CFF'];

const TOOL_TITLE: Record<ToolId, string> = {
  crop: 'Crop & Rotate', color: 'Color & Filters', blur: 'Blur & Markup',
  text: 'Text & Watermark', resize: 'Resize & Format',
};

function hOffset(pos: HPos, container: number, item: number, margin: number): number {
  if (pos === 'left') return margin;
  if (pos === 'right') return container - item - margin;
  return (container - item) / 2;
}
function vOffset(pos: VPos, container: number, item: number, margin: number): number {
  if (pos === 'top') return margin;
  if (pos === 'bottom') return container - item - margin;
  return (container - item) / 2;
}
function signed(v: number): string {
  const r = Math.round(v);
  return r > 0 ? `+${r}` : `${r}`;
}
function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default function StudioScreen({ navigation }: ScreenProps<'Studio'>) {
  const session = useEditorSession();
  const { busy: exporting, save } = useExport();
  const image = session.image;

  const [baseImg, setBaseImg] = useState<SkImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [applying, setApplying] = useState(false);
  const frameRef = useRef<Size>({ width: 0, height: 0 });

  // Color
  const [adj, setAdj] = useState<Adjustments>(NEUTRAL);
  const [presetKey, setPresetKey] = useState('none');
  // Blur / markup
  const [bTool, setBTool] = useState<'region' | 'pen'>('region');
  const [effect, setEffect] = useState<BrushEffect>('blur');
  const [strength, setStrength] = useState(55);
  const [brush, setBrush] = useState(38);
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [current, setCurrent] = useState<Stroke | null>(null);
  const currentRef = useRef<Stroke | null>(null);
  const bToolRef = useRef(bTool);
  const brushRef = useRef(brush);
  const colorRef = useRef(penColor);
  bToolRef.current = bTool;
  brushRef.current = brush;
  colorRef.current = penColor;
  // Text / watermark
  const [tMode, setTMode] = useState<'text' | 'logo'>('text');
  const [text, setText] = useState('© Whisker Shutter');
  const [textColor, setTextColor] = useState(TEXT_COLORS[0]);
  const [tOpacity, setTOpacity] = useState(70);
  const [tSize, setTSize] = useState(8);
  const [hPos, setHPos] = useState<HPos>('right');
  const [vPos, setVPos] = useState<VPos>('bottom');
  const [logoImg, setLogoImg] = useState<SkImage | null>(null);
  // Crop
  const [ratioKey, setRatioKey] = useState<RatioKey>('free');
  const [cropImg, setCropImg] = useState<EditableImage | null>(null);
  const [cropBusy, setCropBusy] = useState(false);
  const overlayRef = useRef<CropOverlayHandle>(null);
  // Resize / format
  const [format, setFormat] = useState<OutFormat>('jpeg');
  const [quality, setQuality] = useState(90);
  const [scale, setScale] = useState(100);

  // Decode the working image into Skia whenever it changes.
  useEffect(() => {
    let alive = true;
    if (!image) {
      setBaseImg(null);
      return;
    }
    setLoading(true);
    loadSkImage(image.uri)
      .then((img) => alive && setBaseImg(img))
      .catch((e) => Alert.alert('Could not load image', messageOf(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [image?.uri]);

  const matrix = useMemo(() => toMatrix(adj), [adj]);
  const amount = useMemo(
    () => (effect === 'blur' ? 4 + (strength / 100) * 40 : 6 + (strength / 100) * 54),
    [effect, strength],
  );
  const effImg = useMemo(
    () => (activeTool === 'blur' && baseImg ? makeEffectImage(baseImg, effect, amount) : null),
    [activeTool, baseImg, effect, amount],
  );

  // ---- brush drawing callbacks ----
  const startStroke = useCallback((x: number, y: number) => {
    const st: Stroke = {
      kind: bToolRef.current === 'pen' ? 'pen' : 'mask',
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
  const drawGesture = useMemo(
    () =>
      Gesture.Pan()
        .maxPointers(1)
        .minDistance(0)
        .onBegin((e) => runOnJS(startStroke)(e.x, e.y))
        .onUpdate((e) => runOnJS(appendStroke)(e.x, e.y))
        .onFinalize(() => runOnJS(endStroke)()),
    [startStroke, appendStroke, endStroke],
  );

  // ---- tool open / cancel ----
  const openTool = useCallback(
    (id: ToolId) => {
      if (id === 'color') { setAdj(NEUTRAL); setPresetKey('none'); }
      if (id === 'blur') { setStrokes([]); setCurrent(null); currentRef.current = null; setBTool('region'); }
      if (id === 'crop') { setCropImg(image); setRatioKey('free'); }
      if (id === 'resize') { setFormat('jpeg'); setQuality(90); setScale(100); }
      setActiveTool(id);
    },
    [image],
  );
  const cancelTool = useCallback(() => {
    setActiveTool(null);
    setCropImg(null);
    setStrokes([]);
    setCurrent(null);
    currentRef.current = null;
  }, []);

  const cropTransform = useCallback(
    async (action: 'rotL' | 'rotR' | 'flipH' | 'flipV') => {
      if (!cropImg || cropBusy) return;
      setCropBusy(true);
      try {
        const ctx = ImageManipulator.manipulate(cropImg.uri);
        if (action === 'rotL') ctx.rotate(-90);
        else if (action === 'rotR') ctx.rotate(90);
        else if (action === 'flipH') ctx.flip('horizontal');
        else ctx.flip('vertical');
        const rendered = await ctx.renderAsync();
        const saved = await rendered.saveAsync({ format: SaveFormat.PNG });
        setCropImg({ uri: saved.uri, width: saved.width, height: saved.height });
      } finally {
        setCropBusy(false);
      }
    },
    [cropImg, cropBusy],
  );

  const pickLogo = useCallback(async () => {
    const picked = await pickFromLibrary();
    if (!picked) return;
    try {
      setLogoImg(await loadSkImage(picked.uri));
    } catch (e) {
      Alert.alert('Could not load logo', messageOf(e));
    }
  }, []);

  // ---- per-tool full-resolution producers ----
  const produceActiveTool = useCallback(async (): Promise<EditableImage> => {
    if (activeTool === 'color') {
      if (!baseImg) throw new Error('Image is not ready yet.');
      const w = baseImg.width();
      const h = baseImg.height();
      const surface = Skia.Surface.MakeOffscreen(w, h);
      if (!surface) throw new Error('Could not allocate a canvas for this image.');
      const canvas = surface.getCanvas();
      const paint = Skia.Paint();
      paint.setColorFilter(Skia.ColorFilter.MakeMatrix(matrix));
      canvas.drawImage(baseImg, 0, 0, paint);
      surface.flush();
      return { uri: saveSkImage(surface.makeImageSnapshot(), 'jpeg', 95), width: w, height: h };
    }
    if (activeTool === 'blur') {
      if (!baseImg || !effImg) throw new Error('Image is not ready yet.');
      const frame = frameRef.current;
      const all = current ? [...strokes, current] : strokes;
      if (all.length === 0) throw new Error('Draw on the image first.');
      const uri = renderRetouch(baseImg, effImg, frame, all);
      return { uri, width: baseImg.width(), height: baseImg.height() };
    }
    if (activeTool === 'text') {
      if (!baseImg) throw new Error('Image is not ready yet.');
      const W = baseImg.width();
      const H = baseImg.height();
      const surface = Skia.Surface.MakeOffscreen(W, H);
      if (!surface) throw new Error('Could not allocate a canvas for this image.');
      const canvas = surface.getCanvas();
      canvas.drawImage(baseImg, 0, 0);
      const margin = 0.03 * Math.min(W, H);
      if (tMode === 'text' && text.trim().length > 0) {
        const fontSize = (tSize / 100) * Math.min(W, H);
        const skFont = matchFont({ fontFamily: 'sans-serif', fontSize, fontWeight: 'bold' });
        const metrics = skFont.getMetrics();
        const tw = skFont.measureText(text).width;
        const th = metrics.descent - metrics.ascent;
        const paint = Skia.Paint();
        paint.setColor(Skia.Color(textColor));
        paint.setAlphaf(tOpacity / 100);
        canvas.drawText(text, hOffset(hPos, W, tw, margin), vOffset(vPos, H, th, margin) - metrics.ascent, paint, skFont);
      } else if (tMode === 'logo' && logoImg) {
        const lw = Math.min((tSize / 100) * W * 3, W * 0.9);
        const lh = lw * (logoImg.height() / logoImg.width());
        const paint = Skia.Paint();
        paint.setAlphaf(tOpacity / 100);
        canvas.drawImageRect(
          logoImg,
          Skia.XYWHRect(0, 0, logoImg.width(), logoImg.height()),
          Skia.XYWHRect(hOffset(hPos, W, lw, margin), vOffset(vPos, H, lh, margin), lw, lh),
          paint,
        );
      }
      surface.flush();
      return { uri: saveSkImage(surface.makeImageSnapshot(), 'png'), width: W, height: H };
    }
    if (activeTool === 'crop') {
      const src = cropImg;
      if (!src) throw new Error('No image selected.');
      const rect = overlayRef.current?.getRect();
      const frame = frameRef.current;
      let ctx = ImageManipulator.manipulate(src.uri);
      if (rect && frame.width > 0 && frame.height > 0) {
        const sx = src.width / frame.width;
        const sy = src.height / frame.height;
        const originX = clamp(Math.round(rect.x * sx), 0, src.width - 1);
        const originY = clamp(Math.round(rect.y * sy), 0, src.height - 1);
        const width = clamp(Math.round(rect.width * sx), 1, src.width - originX);
        const height = clamp(Math.round(rect.height * sy), 1, src.height - originY);
        ctx = ctx.crop({ originX, originY, width, height });
      }
      const rendered = await ctx.renderAsync();
      const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
      return { uri: saved.uri, width: saved.width, height: saved.height };
    }
    // resize / format
    if (!image) throw new Error('No image selected.');
    const targetW = Math.max(1, Math.round(image.width * (scale / 100)));
    const ctx = ImageManipulator.manipulate(image.uri);
    if (scale < 100) ctx.resize({ width: targetW });
    const rendered = await ctx.renderAsync();
    if (format === 'bmp') {
      const png = await rendered.saveAsync({ format: SaveFormat.PNG });
      const sk = await loadSkImage(png.uri);
      return { uri: saveSkImage(sk, 'bmp'), width: sk.width(), height: sk.height() };
    }
    const fmt = format === 'png' ? SaveFormat.PNG : format === 'webp' ? SaveFormat.WEBP : SaveFormat.JPEG;
    const saved = await rendered.saveAsync({ format: fmt, compress: format === 'png' ? 1 : quality / 100 });
    return { uri: saved.uri, width: saved.width, height: saved.height };
  }, [activeTool, baseImg, matrix, effImg, strokes, current, tMode, text, textColor, tOpacity, tSize, hPos, vPos, logoImg, cropImg, image, scale, format, quality]);

  const applyTool = useCallback(async () => {
    if (!activeTool || !image) return;
    const startUri = image.uri;
    setApplying(true);
    try {
      const result = await produceActiveTool();
      session.apply(result, startUri); // reducer drops it if the session moved on
      cancelTool();
    } catch (e) {
      Alert.alert('Could not apply edit', messageOf(e));
    } finally {
      setApplying(false);
    }
  }, [activeTool, image, produceActiveTool, session, cancelTool]);

  // ---- image source pickers ----
  const startFromLibrary = useCallback(async () => {
    const p = await pickFromLibrary();
    if (p) session.begin({ uri: p.uri, width: p.width, height: p.height });
  }, [session]);
  const startFromCamera = useCallback(async () => {
    const p = await pickFromCamera();
    if (p) session.begin({ uri: p.uri, width: p.width, height: p.height });
  }, [session]);

  if (!image) {
    return (
      <PickPrompt
        title="Studio"
        subtitle="Pick one photo, then crop, color, blur, add text and export — every edit stacks on the last."
        onLibrary={startFromLibrary}
        onCamera={startFromCamera}
      />
    );
  }

  const previewImage = activeTool === 'crop' && cropImg ? cropImg : image;
  const fit = fitContain(previewImage.width / previewImage.height, box.width, box.height, spacing.md);
  frameRef.current = fit;
  const dw = fit.width;
  const dh = fit.height;

  const canApply =
    activeTool === 'crop'
      ? !!cropImg
      : activeTool === 'resize'
        ? true
        : activeTool === 'blur'
          ? !!baseImg && (strokes.length > 0 || current !== null)
          : activeTool === 'text'
            ? !!baseImg && ((tMode === 'text' && text.trim().length > 0) || (tMode === 'logo' && !!logoImg))
            : !!baseImg; // color

  return (
    <View style={styles.root}>
      <EditorTopBar
        onClose={() => navigation.goBack()}
        onUndo={session.undo}
        onRedo={session.redo}
        onReset={session.reset}
        onExport={() => save(async () => image.uri)}
        canUndo={session.canUndo}
        canRedo={session.canRedo}
        canReset={session.steps > 0}
        exporting={exporting}
      />

      <View style={styles.infoRow}>
        <Text style={styles.info}>
          {session.steps === 0 ? 'Original' : `${session.steps} edit${session.steps === 1 ? '' : 's'}`}
          {'  ·  '}
          {previewImage.width}×{previewImage.height}
        </Text>
        <Pressable onPress={startFromLibrary} hitSlop={8}>
          <Text style={styles.change}>Change photo</Text>
        </Pressable>
      </View>

      <View style={styles.stage} onLayout={(e) => setBox(e.nativeEvent.layout)}>
        {dw > 1 && dh > 1 && (
          <ZoomPan width={dw} height={dh}>
            {activeTool === 'crop' && cropImg ? (
              <View style={{ width: dw, height: dh }}>
                <RNImage
                  source={{ uri: cropImg.uri }}
                  style={{ width: dw, height: dh }}
                  resizeMode="contain"
                />
                <CropOverlay
                  ref={overlayRef}
                  frameWidth={dw}
                  frameHeight={dh}
                  ratio={ratioKey === 'free' ? null : ratioKey === 'orig' ? cropImg.width / cropImg.height : RATIO_VALUE[ratioKey]}
                  key={`${dw}x${dh}-${ratioKey}`}
                />
              </View>
            ) : activeTool === 'blur' ? (
              <GestureDetector gesture={drawGesture}>
                <View style={{ width: dw, height: dh }}>
                  <Canvas style={{ width: dw, height: dh }}>{renderCanvasLayer()}</Canvas>
                </View>
              </GestureDetector>
            ) : (
              <View style={{ width: dw, height: dh }}>
                <Canvas style={{ width: dw, height: dh }}>{renderCanvasLayer()}</Canvas>
              </View>
            )}
          </ZoomPan>
        )}
        {loading && (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator color={colors.text} />
          </View>
        )}
        {cropBusy && (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator color={colors.text} />
          </View>
        )}
      </View>

      {activeTool && (
        <ToolSheet
          title={TOOL_TITLE[activeTool]}
          onApply={applyTool}
          onCancel={cancelTool}
          applying={applying}
          applyDisabled={!canApply}
        >
          {renderPanel()}
        </ToolSheet>
      )}

      <ToolBar active={activeTool} onSelect={openTool} />
    </View>
  );

  // ---- live Skia composition for the non-crop tools ----
  function renderCanvasLayer() {
    if (!baseImg) return null;
    const base = <SkiaImage image={baseImg} x={0} y={0} width={dw} height={dh} fit="fill" />;

    if (activeTool === 'color') {
      return (
        <SkiaImage image={baseImg} x={0} y={0} width={dw} height={dh} fit="fill">
          <ColorMatrix matrix={matrix} />
        </SkiaImage>
      );
    }
    if (activeTool === 'blur') {
      const all = current ? [...strokes, current] : strokes;
      const maskStrokes = all.filter((s) => s.kind === 'mask');
      const penStrokes = all.filter((s) => s.kind === 'pen');
      return (
        <>
          {base}
          {maskStrokes.length > 0 && effImg && (
            <Mask
              mode="alpha"
              mask={
                <Group>
                  {maskStrokes.map((st, i) => (
                    <SkiaPath key={`m${i}`} path={buildPath(st.points)} style="stroke" strokeWidth={st.width} strokeCap="round" strokeJoin="round" color="white" />
                  ))}
                </Group>
              }
            >
              <SkiaImage image={effImg} x={0} y={0} width={dw} height={dh} fit="fill" />
            </Mask>
          )}
          {penStrokes.map((st, i) => (
            <SkiaPath key={`p${i}`} path={buildPath(st.points)} style="stroke" strokeWidth={st.width} strokeCap="round" strokeJoin="round" color={st.color} />
          ))}
        </>
      );
    }
    if (activeTool === 'text') {
      const margin = 0.03 * Math.min(dw, dh);
      let textEl = null;
      let logoEl = null;
      if (tMode === 'text' && text.trim().length > 0) {
        const fontSize = (tSize / 100) * Math.min(dw, dh);
        const skFont = matchFont({ fontFamily: 'sans-serif', fontSize, fontWeight: 'bold' });
        const metrics = skFont.getMetrics();
        const tw = skFont.measureText(text).width;
        const th = metrics.descent - metrics.ascent;
        textEl = (
          <SkiaText x={hOffset(hPos, dw, tw, margin)} y={vOffset(vPos, dh, th, margin) - metrics.ascent} text={text} font={skFont} color={textColor} />
        );
      }
      if (tMode === 'logo' && logoImg) {
        const lw = Math.min((tSize / 100) * dw * 3, dw * 0.9);
        const lh = lw * (logoImg.height() / logoImg.width());
        logoEl = <SkiaImage image={logoImg} x={hOffset(hPos, dw, lw, margin)} y={vOffset(vPos, dh, lh, margin)} width={lw} height={lh} fit="fill" />;
      }
      return (
        <>
          {base}
          <Group opacity={tOpacity / 100}>
            {textEl}
            {logoEl}
          </Group>
        </>
      );
    }
    return base; // resize / none
  }

  // ---- contextual controls for the active tool ----
  function renderPanel() {
    if (!image) return null;
    if (activeTool === 'color') {
      return (
        <>
          <Segmented options={PRESET_OPTIONS} value={presetKey} onChange={(k) => { const p = PRESETS.find((x) => x.key === k); if (p) { setAdj(p.adj); setPresetKey(k); } }} scroll />
          {(['brightness', 'contrast', 'saturation', 'warmth'] as (keyof Adjustments)[]).map((f) => (
            <LabeledSlider
              key={f}
              label={f[0].toUpperCase() + f.slice(1)}
              value={adj[f]}
              min={-100}
              max={100}
              format={signed}
              onChange={(v) => { setAdj((a) => ({ ...a, [f]: v })); setPresetKey('custom'); }}
              resetTo={0}
            />
          ))}
        </>
      );
    }
    if (activeTool === 'blur') {
      return (
        <>
          <Segmented options={BRUSH_TOOL_OPTIONS} value={bTool} onChange={setBTool} />
          {bTool === 'region' ? (
            <>
              <Segmented options={EFFECT_OPTIONS} value={effect} onChange={setEffect} />
              <LabeledSlider label={effect === 'blur' ? 'Blur strength' : 'Pixel size'} value={strength} min={0} max={100} format={(v) => `${Math.round(v)}%`} onChange={setStrength} resetTo={55} />
              <LabeledSlider label="Brush size" value={brush} min={10} max={90} format={(v) => `${Math.round(v)}px`} onChange={setBrush} resetTo={38} />
            </>
          ) : (
            <>
              <Swatches colors={PEN_COLORS} value={penColor} onChange={setPenColor} />
              <LabeledSlider label="Brush size" value={brush} min={4} max={60} format={(v) => `${Math.round(v)}px`} onChange={setBrush} resetTo={20} />
            </>
          )}
          <View style={styles.rowButtons}>
            <View style={styles.grow}><Button title="Undo" icon="arrow-undo-outline" variant="secondary" onPress={() => setStrokes((s) => s.slice(0, -1))} disabled={strokes.length === 0} fullWidth /></View>
            <View style={styles.grow}><Button title="Clear" icon="trash-outline" variant="ghost" onPress={() => { currentRef.current = null; setCurrent(null); setStrokes([]); }} disabled={strokes.length === 0 && !current} fullWidth /></View>
          </View>
        </>
      );
    }
    if (activeTool === 'text') {
      return (
        <>
          <Segmented options={TEXT_MODE_OPTIONS} value={tMode} onChange={setTMode} />
          {tMode === 'text' ? (
            <>
              <TextInput value={text} onChangeText={setText} placeholder="Watermark text" placeholderTextColor={colors.textFaint} style={styles.input} />
              <Swatches colors={TEXT_COLORS} value={textColor} onChange={setTextColor} />
            </>
          ) : (
            <Button title={logoImg ? 'Change logo image' : 'Choose logo image'} icon="image-outline" variant="secondary" onPress={pickLogo} fullWidth />
          )}
          <PositionGrid hPos={hPos} vPos={vPos} onChange={(h, v) => { setHPos(h); setVPos(v); }} />
          <LabeledSlider label="Size" value={tSize} min={3} max={20} format={(v) => `${Math.round(v)}%`} onChange={setTSize} resetTo={8} />
          <LabeledSlider label="Opacity" value={tOpacity} min={5} max={100} format={(v) => `${Math.round(v)}%`} onChange={setTOpacity} resetTo={70} />
        </>
      );
    }
    if (activeTool === 'crop') {
      return (
        <>
          <Segmented options={RATIO_OPTIONS} value={ratioKey} onChange={setRatioKey} scroll />
          <View style={styles.transformRow}>
            <TransformButton icon="return-up-back" label="Rotate L" onPress={() => cropTransform('rotL')} disabled={cropBusy} />
            <TransformButton icon="return-up-forward" label="Rotate R" onPress={() => cropTransform('rotR')} disabled={cropBusy} />
            <TransformButton icon="swap-horizontal" label="Flip H" onPress={() => cropTransform('flipH')} disabled={cropBusy} />
            <TransformButton icon="swap-vertical" label="Flip V" onPress={() => cropTransform('flipV')} disabled={cropBusy} />
          </View>
        </>
      );
    }
    // resize
    const lossless = format === 'png' || format === 'bmp';
    const targetW = Math.max(1, Math.round(image.width * (scale / 100)));
    const targetH = Math.max(1, Math.round(image.height * (scale / 100)));
    return (
      <>
        <Segmented options={FORMAT_OPTIONS} value={format} onChange={setFormat} />
        {!lossless && (
          <LabeledSlider label="Quality" value={quality} min={10} max={100} format={(v) => `${Math.round(v)}%`} onChange={setQuality} resetTo={90} />
        )}
        <LabeledSlider label="Scale" value={scale} min={10} max={100} step={5} format={(v) => `${Math.round(v)}%`} onChange={setScale} resetTo={100} />
        <Text style={styles.hint}>Output: {targetW}×{targetH}px · {format.toUpperCase()}</Text>
      </>
    );
  }
}

function Swatches({ colors: list, value, onChange }: { colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <View style={styles.swatchRow}>
      {list.map((c) => (
        <Pressable key={c} onPress={() => onChange(c)} style={[styles.swatch, { backgroundColor: c }, value === c && styles.swatchActive]} />
      ))}
    </View>
  );
}

function TransformButton({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.tBtn, pressed && styles.pressed, disabled && styles.tBtnDisabled]}>
      <Ionicons name={icon} size={20} color={colors.text} />
      <Text style={styles.tLabel}>{label}</Text>
    </Pressable>
  );
}

function PositionGrid({ hPos, vPos, onChange }: { hPos: HPos; vPos: VPos; onChange: (h: HPos, v: VPos) => void }) {
  const hs: HPos[] = ['left', 'center', 'right'];
  const vs: VPos[] = ['top', 'middle', 'bottom'];
  return (
    <View style={styles.grid}>
      {vs.map((v) => (
        <View key={v} style={styles.gridRow}>
          {hs.map((h) => {
            const active = h === hPos && v === vPos;
            return (
              <Pressable key={`${h}-${v}`} onPress={() => onChange(h, v)} style={[styles.cell, active && styles.cellActive]}>
                <View style={[styles.dot, active && styles.dotActive]} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  info: { color: colors.textDim, fontSize: font.small, fontWeight: '600' },
  change: { color: colors.primary, fontSize: font.small, fontWeight: '700' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  hint: { color: colors.textDim, fontSize: font.small },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: font.body,
    borderWidth: 1,
    borderColor: colors.border,
  },
  swatchRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  swatch: { width: 34, height: 34, borderRadius: radius.pill, borderWidth: 2, borderColor: 'transparent' },
  swatchActive: { borderColor: colors.primary, transform: [{ scale: 1.1 }] },
  rowButtons: { flexDirection: 'row', gap: spacing.md },
  grow: { flex: 1 },
  transformRow: { flexDirection: 'row', gap: spacing.sm },
  tBtn: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, paddingVertical: spacing.sm, alignItems: 'center', gap: 4 },
  tBtnDisabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  tLabel: { color: colors.textDim, fontSize: font.tiny, fontWeight: '600' },
  grid: { gap: spacing.sm, alignSelf: 'center' },
  gridRow: { flexDirection: 'row', gap: spacing.sm },
  cell: { width: 48, height: 34, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  cellActive: { borderColor: colors.primary, backgroundColor: colors.primaryDim },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textFaint },
  dotActive: { backgroundColor: colors.text },
});
