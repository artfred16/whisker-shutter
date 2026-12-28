import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { LinearGradient, Rect, vec } from '@shopify/react-native-skia';
import { Canvas } from './PhotoCanvas';
import { colors, radius, spacing } from '../theme';
import { clamp } from '../utils/geometry';
import { hexToHsl, hslToHex } from '../utils/color';
import { LabeledSlider } from './LabeledSlider';

const BAR_H = 28;
const HUES = ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000'];

type Props = {
  value: string;
  onChange: (hex: string) => void;
};

/** A compact custom color picker: a hue bar (drag) + a lightness slider. */
export function ColorPicker({ value, onChange }: Props) {
  // Initialize from the incoming color so reopening the picker shows it (not red).
  const initial = useMemo(() => hexToHsl(value), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [hue, setHue] = useState(initial.h);
  const [light, setLight] = useState(initial.l < 5 ? 50 : Math.min(95, initial.l));
  const [width, setWidth] = useState(0);

  const setFromX = (x: number) => {
    const h = clamp(width > 0 ? x / width : 0, 0, 1) * 360;
    setHue(h);
    onChange(hslToHex(h, 100, light));
  };

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .activeOffsetX([-6, 6]) // let the parent ScrollView keep vertical scrolling
        .onBegin((e) => runOnJS(setFromX)(e.x))
        .onUpdate((e) => runOnJS(setFromX)(e.x)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, light],
  );

  const thumbX = clamp((hue / 360) * width - 9, 0, Math.max(0, width - 18));

  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <View style={[styles.preview, { backgroundColor: value }]} />
        <GestureDetector gesture={pan}>
          <View
            style={styles.barWrap}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          >
            {width > 0 && (
              <Canvas style={styles.bar}>
                <Rect x={0} y={0} width={width} height={BAR_H}>
                  <LinearGradient start={vec(0, 0)} end={vec(width, 0)} colors={HUES} />
                </Rect>
              </Canvas>
            )}
            <View style={[styles.thumb, { left: thumbX }]} />
          </View>
        </GestureDetector>
      </View>
      <LabeledSlider
        label="Lightness"
        value={light}
        min={5}
        max={95}
        format={(v) => `${Math.round(v)}%`}
        onChange={(l) => {
          setLight(l);
          onChange(hslToHex(hue, 100, l));
        }}
        resetTo={50}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  preview: {
    width: BAR_H,
    height: BAR_H,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  barWrap: { flex: 1, height: BAR_H, justifyContent: 'center' },
  bar: { width: '100%', height: BAR_H, borderRadius: radius.sm, overflow: 'hidden' },
  thumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    backgroundColor: 'transparent',
  },
});
