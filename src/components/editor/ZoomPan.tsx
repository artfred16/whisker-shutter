import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { clamp } from '../../utils/geometry';
import { useMouseZoom } from './useMouseZoom';

const MAX_SCALE = 6;

type Props = {
  width: number;
  height: number;
  /** Changing this resets the zoom/pan (e.g. when the working image changes). */
  resetKey?: string;
  /** With a mouse, dragging moves the zoomed photo. Off while a tool uses the drag. */
  dragPans?: boolean;
  children: ReactNode;
};

/**
 * Wraps preview content in a pinch-to-zoom + two-finger-pan surface. Two-finger
 * gestures live here; any one-finger tool gesture nested inside `children` keeps
 * working (and reads coordinates in the un-transformed content space). Double-tap
 * resets the view.
 */
export function ZoomPan({ width, height, resetKey, dragPans = false, children }: Props) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);

  // Reset the transform when the underlying image changes, so a stale zoom/pan
  // can't leave the new (differently-sized) image off-center or clipped.
  useEffect(() => {
    scale.value = 1;
    savedScale.value = 1;
    tx.value = 0;
    ty.value = 0;
    savedTx.value = 0;
    savedTy.value = 0;
  }, [resetKey, scale, savedScale, tx, ty, savedTx, savedTy]);

  const clipRef = useRef<View>(null);
  useMouseZoom(
    clipRef,
    { scale, savedScale, tx, ty, savedTx, savedTy },
    { width, height, maxScale: MAX_SCALE, dragPans },
  );

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = clamp(savedScale.value * e.scale, 1, MAX_SCALE);
      // Keep the pan within the (possibly shrunk) bounds as we zoom out.
      const maxX = ((scale.value - 1) * width) / 2;
      const maxY = ((scale.value - 1) * height) / 2;
      tx.value = clamp(tx.value, -maxX, maxX);
      ty.value = clamp(ty.value, -maxY, maxY);
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      if (scale.value <= 1.01) {
        scale.value = withTiming(1);
        tx.value = withTiming(0);
        ty.value = withTiming(0);
        savedScale.value = 1;
        savedTx.value = 0;
        savedTy.value = 0;
      } else {
        savedTx.value = tx.value;
        savedTy.value = ty.value;
      }
    });

  const twoFingerPan = Gesture.Pan()
    .minPointers(2)
    .onUpdate((e) => {
      // Only pan when zoomed in, and never past the image edges — otherwise the
      // content (and its draw/crop surface) could drift outside the clip.
      const maxX = Math.max(0, ((scale.value - 1) * width) / 2);
      const maxY = Math.max(0, ((scale.value - 1) * height) / 2);
      tx.value = clamp(savedTx.value + e.translationX, -maxX, maxX);
      ty.value = clamp(savedTy.value + e.translationY, -maxY, maxY);
    })
    .onEnd(() => {
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(250)
    .onEnd(() => {
      scale.value = withTiming(1);
      tx.value = withTiming(0);
      ty.value = withTiming(0);
      savedScale.value = 1;
      savedTx.value = 0;
      savedTy.value = 0;
    });

  const zoomGesture = Gesture.Simultaneous(pinch, twoFingerPan, doubleTap);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={zoomGesture}>
      <View ref={clipRef} style={[styles.clip, { width, height }]}>
        <Animated.View style={[{ width, height }, animatedStyle]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
