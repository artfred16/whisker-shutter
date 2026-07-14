import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { ActionBar } from '../components/ActionBar';
import { ApplyBar } from '../components/ApplyBar';
import { CropOverlay, type CropOverlayHandle } from '../components/CropOverlay';
import { EditorLayout } from '../components/EditorLayout';
import { HeaderButton } from '../components/HeaderButton';
import { Panel } from '../components/Panel';
import { PickPrompt } from '../components/PickPrompt';
import { Segmented, type SegmentOption } from '../components/Segmented';
import { Stage } from '../components/Stage';
import { useEditorSession, type EditableImage } from '../editor/EditorSession';
import { useExport } from '../hooks/useExport';
import { usePickedImage } from '../hooks/usePickedImage';
import type { ScreenProps } from '../navigation/types';
import { colors, font, radius, spacing } from '../theme';
import { clamp } from '../utils/geometry';
import type { Size } from '../utils/geometry';

type RatioKey = 'free' | 'orig' | '1' | '45' | '34' | '43' | '169' | '916';

const RATIO_VALUE: Record<Exclude<RatioKey, 'free' | 'orig'>, number> = {
  '1': 1,
  '45': 4 / 5,
  '34': 3 / 4,
  '43': 4 / 3,
  '169': 16 / 9,
  '916': 9 / 16,
};

const RATIO_OPTIONS: SegmentOption<RatioKey>[] = [
  { label: 'Free', value: 'free' },
  { label: 'Original', value: 'orig' },
  { label: '1:1', value: '1' },
  { label: '4:5', value: '45' },
  { label: '3:4', value: '34' },
  { label: '4:3', value: '43' },
  { label: '16:9', value: '169' },
  { label: '9:16', value: '916' },
];

export default function CropScreen({ navigation, route }: ScreenProps<'Crop'>) {
  const studio = route.params?.studio === true;
  const session = useEditorSession();
  const picked = usePickedImage();
  const { fromLibrary, fromCamera } = picked;
  const { busy, save, share, apply } = useExport();

  const source = studio ? session.image : picked.image;

  // Local working copy so rotate/flip can update the preview in both modes.
  const [work, setWork] = useState<EditableImage | null>(source);
  const [ratioKey, setRatioKey] = useState<RatioKey>('free');
  const [working, setWorking] = useState(false);
  const overlayRef = useRef<CropOverlayHandle>(null);
  const frameRef = useRef<Size>({ width: 0, height: 0 });

  // Re-sync the working copy whenever the source image changes.
  useEffect(() => {
    setWork(source ?? null);
  }, [source?.uri]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        work && !studio ? (
          <HeaderButton icon="image-outline" label="Replace" onPress={fromLibrary} />
        ) : null,
    });
  }, [navigation, work, studio, fromLibrary]);

  const ratio: number | null = useMemo(() => {
    if (!work) return null;
    if (ratioKey === 'free') return null;
    if (ratioKey === 'orig') return work.width / work.height;
    return RATIO_VALUE[ratioKey];
  }, [ratioKey, work]);

  const applyTransform = useCallback(
    async (action: 'rotL' | 'rotR' | 'flipH' | 'flipV') => {
      if (!work || working) return;
      setWorking(true);
      try {
        const ctx = ImageManipulator.manipulate(work.uri);
        if (action === 'rotL') ctx.rotate(-90);
        else if (action === 'rotR') ctx.rotate(90);
        else if (action === 'flipH') ctx.flip('horizontal');
        else ctx.flip('vertical');
        const rendered = await ctx.renderAsync();
        const saved = await rendered.saveAsync({ format: SaveFormat.PNG });
        setWork({ uri: saved.uri, width: saved.width, height: saved.height });
      } finally {
        setWorking(false);
      }
    },
    [work, working],
  );

  const produceResult = useCallback(async (): Promise<EditableImage> => {
    if (!work) throw new Error('No image selected.');
    const rect = overlayRef.current?.getRect();
    const frame = frameRef.current;
    let ctx = ImageManipulator.manipulate(work.uri);
    if (rect && frame.width > 0 && frame.height > 0) {
      const sx = work.width / frame.width;
      const sy = work.height / frame.height;
      const originX = clamp(Math.round(rect.x * sx), 0, work.width - 1);
      const originY = clamp(Math.round(rect.y * sy), 0, work.height - 1);
      const width = clamp(Math.round(rect.width * sx), 1, work.width - originX);
      const height = clamp(Math.round(rect.height * sy), 1, work.height - originY);
      ctx = ctx.crop({ originX, originY, width, height });
    }
    const rendered = await ctx.renderAsync();
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
    return { uri: saved.uri, width: saved.width, height: saved.height };
  }, [work]);

  const produceUri = useCallback(async () => (await produceResult()).uri, [produceResult]);

  const onApply = useCallback(async () => {
    const startedFrom = work?.uri;
    const result = await apply(produceResult);
    if (result && navigation.isFocused()) {
      session.apply(result, startedFrom);
      navigation.goBack();
    }
  }, [apply, produceResult, session, navigation, work]);

  if (!work) {
    return studio ? null : (
      <PickPrompt
        title="Crop & straighten"
        subtitle="Drag the handles to crop, lock an aspect ratio, rotate or flip."
        onLibrary={fromLibrary}
        onCamera={fromCamera}
      />
    );
  }

  return (
    <EditorLayout
      preview={
        <Stage ratio={work.width / work.height}>
          {(size) => {
            frameRef.current = size;
            return (
              <View style={{ width: size.width, height: size.height }}>
                <Image
                  source={{ uri: work.uri }}
                  style={{ width: size.width, height: size.height }}
                  resizeMode="contain"
                />
                <CropOverlay
                  ref={overlayRef}
                  frameWidth={size.width}
                  frameHeight={size.height}
                  ratio={ratio}
                  // Remount the overlay when the source orientation changes so its
                  // internal shared values reset to the new frame.
                  key={`${size.width}x${size.height}-${ratioKey}`}
                />
                {working && (
                  <View style={styles.workingOverlay}>
                    <ActivityIndicator color={colors.text} />
                  </View>
                )}
              </View>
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
            disabled={working}
          />
        ) : (
          <ActionBar
            onSave={() => save(produceUri)}
            onShare={() => share(produceUri)}
            saving={busy}
            disabled={working}
            saveLabel="Crop & Save"
          />
        )
      }
    >
      <Panel title="Aspect ratio">
        <Segmented options={RATIO_OPTIONS} value={ratioKey} onChange={setRatioKey} scroll />
      </Panel>

      <Panel title="Transform">
        <View style={styles.transformRow}>
          <TransformButton icon="return-up-back" label="Rotate L" onPress={() => applyTransform('rotL')} disabled={working} />
          <TransformButton icon="return-up-forward" label="Rotate R" onPress={() => applyTransform('rotR')} disabled={working} />
          <TransformButton icon="swap-horizontal" label="Flip H" onPress={() => applyTransform('flipH')} disabled={working} />
          <TransformButton icon="swap-vertical" label="Flip V" onPress={() => applyTransform('flipV')} disabled={working} />
        </View>
        <Text style={styles.hint}>Current: {work.width}×{work.height}px</Text>
      </Panel>
    </EditorLayout>
  );
}

function TransformButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.tBtn, pressed && styles.tBtnPressed, disabled && styles.tBtnDisabled]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
      <Text style={styles.tLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  transformRow: { flexDirection: 'row', gap: spacing.sm },
  tBtn: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  tBtnPressed: { opacity: 0.7 },
  tBtnDisabled: { opacity: 0.4 },
  tLabel: { color: colors.textDim, fontSize: font.tiny, fontWeight: '600' },
  hint: { color: colors.textDim, fontSize: font.small },
  workingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
