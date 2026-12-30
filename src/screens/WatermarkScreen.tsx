import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Alert } from '../utils/alert';
import {
  Group,
  Image as SkiaImage,
  Skia,
  Text as SkiaText,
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
import { useReleaseImage } from '../hooks/useReleaseImage';
import { usePickedImage } from '../hooks/usePickedImage';
import type { ScreenProps } from '../navigation/types';
import { colors, font, radius, spacing } from '../theme';
import { colorLabel } from '../utils/color';
import { pickFromLibrary } from '../utils/media';
import { loadSkImage, saveSurface } from '../utils/skia';
import { boldFont, textWidth as measureWidth } from '../utils/fonts';
import { closeOnEnter } from '../utils/closeOnEnter';
import { makeOffscreen, releaseImage } from '../utils/surface';

type Mode = 'text' | 'logo';
type HPos = 'left' | 'center' | 'right';
type VPos = 'top' | 'middle' | 'bottom';

const MODE_OPTIONS: SegmentOption<Mode>[] = [
  { label: 'Text', value: 'text' },
  { label: 'Logo', value: 'logo' },
];
const TEXT_COLORS = ['#FFFFFF', '#111111', '#FF5D5D', '#FFBE4F', '#3ECF8E', '#4F8CFF'];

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

export default function WatermarkScreen({ navigation, route }: ScreenProps<'Watermark'>) {
  const studio = route.params?.studio === true;
  const session = useEditorSession();
  const picked = usePickedImage();
  const { fromLibrary, fromCamera } = picked;
  const { busy, save, share, apply } = useExport();

  const image = studio ? session.image : picked.image;

  const [baseImg, setBaseImg] = useState<SkImage | null>(null);
  useReleaseImage(baseImg);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<Mode>('text');
  const [text, setText] = useState('© Whisker Shutter');
  const [textColor, setTextColor] = useState(TEXT_COLORS[0]);
  const [opacity, setOpacity] = useState(70);
  const [size, setSize] = useState(8); // % of min dimension (text) / width (logo scaled below)
  const [hPos, setHPos] = useState<HPos>('right');
  const [vPos, setVPos] = useState<VPos>('bottom');

  const [logoImg, setLogoImg] = useState<SkImage | null>(null);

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
      .then((img) => (alive ? setBaseImg(img) : releaseImage(img)))
      .catch((e) => Alert.alert('Could not load image', String(e?.message ?? e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [image]);

  const pickLogo = useCallback(async () => {
    const picked = await pickFromLibrary();
    if (!picked) return;
    try {
      const img = await loadSkImage(picked.uri);
      setLogoImg(img);
    } catch (e) {
      Alert.alert('Could not load logo', String((e as Error)?.message ?? e));
    }
  }, []);

  const produceResult = useCallback(async (): Promise<EditableImage> => {
    if (!baseImg) throw new Error('Image is not ready yet.');
    const W = baseImg.width();
    const H = baseImg.height();
    const surface = makeOffscreen(W, H);
    if (!surface) throw new Error('Could not allocate a canvas for this image.');
    const canvas = surface.getCanvas();
    canvas.drawImage(baseImg, 0, 0);
    const margin = 0.03 * Math.min(W, H);

    if (mode === 'text' && text.trim().length > 0) {
      const fontSize = (size / 100) * Math.min(W, H);
      const skFont = boldFont('sans-serif', fontSize);
      const metrics = skFont.getMetrics();
      const textWidth = measureWidth(skFont, text);
      const textHeight = metrics.descent - metrics.ascent;
      const x = hOffset(hPos, W, textWidth, margin);
      const top = vOffset(vPos, H, textHeight, margin);
      const baselineY = top - metrics.ascent;
      const paint = Skia.Paint();
      paint.setColor(Skia.Color(textColor));
      paint.setAlphaf(opacity / 100);
      canvas.drawText(text, x, baselineY, paint, skFont);
    } else if (mode === 'logo' && logoImg) {
      const logoW = (size / 100) * W * 3; // size slider reads smaller for text; scale up for logos
      const scaled = Math.min(logoW, W * 0.9);
      const logoH = scaled * (logoImg.height() / logoImg.width());
      const x = hOffset(hPos, W, scaled, margin);
      const y = vOffset(vPos, H, logoH, margin);
      const paint = Skia.Paint();
      paint.setAlphaf(opacity / 100);
      canvas.drawImageRect(
        logoImg,
        Skia.XYWHRect(0, 0, logoImg.width(), logoImg.height()),
        Skia.XYWHRect(x, y, scaled, logoH),
        paint,
      );
    }

    surface.flush();
    const uri = saveSurface(surface, 'png');
    return { uri, width: W, height: H };
  }, [baseImg, mode, text, size, hPos, vPos, textColor, opacity, logoImg]);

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
        title="Add a watermark"
        subtitle="Stamp your photo with custom text or a logo, positioned anywhere."
        onLibrary={fromLibrary}
        onCamera={fromCamera}
      />
    );
  }

  const canExport =
    !!baseImg && ((mode === 'text' && text.trim().length > 0) || (mode === 'logo' && !!logoImg));

  return (
    <EditorLayout
      preview={
        <Stage ratio={image.width / image.height}>
          {(stage) => {
            if (!baseImg || loading) {
              return (
                <View style={[styles.center, { width: stage.width, height: stage.height }]}>
                  <ActivityIndicator color={colors.text} />
                </View>
              );
            }
            return (
              <PreviewCanvas
                baseImg={baseImg}
                dw={stage.width}
                dh={stage.height}
                mode={mode}
                text={text}
                textColor={textColor}
                opacity={opacity}
                size={size}
                hPos={hPos}
                vPos={vPos}
                logoImg={logoImg}
              />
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
            disabled={!canExport}
          />
        ) : (
          <ActionBar
            onSave={() => save(produceUri)}
            onShare={() => share(produceUri)}
            saving={busy}
            disabled={!canExport}
            saveLabel="Save"
          />
        )
      }
    >
      <Panel title="Type">
        <Segmented options={MODE_OPTIONS} value={mode} onChange={setMode} />
      </Panel>

      {mode === 'text' ? (
        <Panel title="Text">
          <TextInput
            value={text}
            onChangeText={setText}
            onKeyPress={closeOnEnter}
            placeholder="Enter watermark text"
            placeholderTextColor={colors.textFaint}
            style={styles.input}
          />
          <View style={styles.swatchRow}>
            {TEXT_COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setTextColor(c)}
                accessibilityRole="button"
                accessibilityLabel={colorLabel(c)}
                style={[styles.swatch, { backgroundColor: c }, textColor === c && styles.swatchActive]}
              />
            ))}
          </View>
        </Panel>
      ) : (
        <Panel title="Logo">
          <Button
            title={logoImg ? 'Change logo image' : 'Choose logo image'}
            icon="image-outline"
            variant="secondary"
            onPress={pickLogo}
            fullWidth
          />
          <Text style={styles.hint}>
            {logoImg ? 'Logo loaded. PNG logos keep their transparency.' : 'Pick a PNG/JPG to stamp on the photo.'}
          </Text>
        </Panel>
      )}

      <Panel title="Placement">
        <PositionGrid hPos={hPos} vPos={vPos} onChange={(h, v) => { setHPos(h); setVPos(v); }} />
      </Panel>

      <Panel title="Style">
        <LabeledSlider
          label="Size"
          value={size}
          min={mode === 'text' ? 3 : 5}
          max={mode === 'text' ? 20 : 30}
          format={(v) => `${Math.round(v)}%`}
          onChange={setSize}
          resetTo={8}
        />
        <LabeledSlider
          label="Opacity"
          value={opacity}
          min={5}
          max={100}
          format={(v) => `${Math.round(v)}%`}
          onChange={setOpacity}
          resetTo={70}
        />
      </Panel>
    </EditorLayout>
  );
}

function PreviewCanvas({
  baseImg,
  dw,
  dh,
  mode,
  text,
  textColor,
  opacity,
  size,
  hPos,
  vPos,
  logoImg,
}: {
  baseImg: SkImage;
  dw: number;
  dh: number;
  mode: Mode;
  text: string;
  textColor: string;
  opacity: number;
  size: number;
  hPos: HPos;
  vPos: VPos;
  logoImg: SkImage | null;
}) {
  const margin = 0.03 * Math.min(dw, dh);

  const textLayout = useMemo(() => {
    if (mode !== 'text' || text.trim().length === 0) return null;
    const fontSize = (size / 100) * Math.min(dw, dh);
    const skFont = boldFont('sans-serif', fontSize);
    const metrics = skFont.getMetrics();
    const textWidth = measureWidth(skFont, text);
    const textHeight = metrics.descent - metrics.ascent;
    const x = hOffset(hPos, dw, textWidth, margin);
    const top = vOffset(vPos, dh, textHeight, margin);
    return { skFont, x, baselineY: top - metrics.ascent };
  }, [mode, text, size, dw, dh, hPos, vPos, margin]);

  const logoLayout = useMemo(() => {
    if (mode !== 'logo' || !logoImg) return null;
    const logoW = Math.min((size / 100) * dw * 3, dw * 0.9);
    const logoH = logoW * (logoImg.height() / logoImg.width());
    const x = hOffset(hPos, dw, logoW, margin);
    const y = vOffset(vPos, dh, logoH, margin);
    return { x, y, w: logoW, h: logoH };
  }, [mode, logoImg, size, dw, dh, hPos, vPos, margin]);

  return (
    <Canvas style={{ width: dw, height: dh }}>
      <SkiaImage image={baseImg} x={0} y={0} width={dw} height={dh} fit="fill" />
      <Group opacity={opacity / 100}>
        {textLayout && (
          <SkiaText
            x={textLayout.x}
            y={textLayout.baselineY}
            text={text}
            font={textLayout.skFont}
            color={textColor}
          />
        )}
        {logoLayout && logoImg && (
          <SkiaImage
            image={logoImg}
            x={logoLayout.x}
            y={logoLayout.y}
            width={logoLayout.w}
            height={logoLayout.h}
            fit="fill"
          />
        )}
      </Group>
    </Canvas>
  );
}

function PositionGrid({
  hPos,
  vPos,
  onChange,
}: {
  hPos: HPos;
  vPos: VPos;
  onChange: (h: HPos, v: VPos) => void;
}) {
  const hs: HPos[] = ['left', 'center', 'right'];
  const vs: VPos[] = ['top', 'middle', 'bottom'];
  return (
    <View style={styles.grid}>
      {vs.map((v) => (
        <View key={v} style={styles.gridRow}>
          {hs.map((h) => {
            const active = h === hPos && v === vPos;
            return (
              <Pressable
                key={`${h}-${v}`}
                onPress={() => onChange(h, v)}
                accessibilityRole="button"
                accessibilityLabel={`Position ${v} ${h}`}
                style={[styles.cell, active && styles.cellActive]}
              >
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
  center: { alignItems: 'center', justifyContent: 'center' },
  hint: { color: colors.textDim, fontSize: font.small, lineHeight: 18 },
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
  swatch: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: { borderColor: colors.primary, transform: [{ scale: 1.1 }] },
  grid: { gap: spacing.sm, alignSelf: 'center' },
  gridRow: { flexDirection: 'row', gap: spacing.sm },
  cell: {
    width: 54,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellActive: { borderColor: colors.primary, backgroundColor: colors.primaryDim },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.textFaint },
  dotActive: { backgroundColor: colors.text },
});
