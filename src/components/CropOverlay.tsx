import {
  forwardRef,
  useEffect,
  useImperativeHandle,
} from 'react';
import { StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { colors } from '../theme';
import { clamp } from '../utils/geometry';

export type Rect = { x: number; y: number; width: number; height: number };
export type CropOverlayHandle = { getRect: () => Rect };

type Props = {
  frameWidth: number;
  frameHeight: number;
  /** width / height. null => free-form. */
  ratio: number | null;
};

const MIN = 48;
const HANDLE = 28;

type Corner = 'tl' | 'tr' | 'bl' | 'br';

/** Largest centered rect of `ratio` inside the frame (or the whole frame if free). */
function maxRect(ratio: number | null, fw: number, fh: number): Rect {
  if (!ratio) return { x: 0, y: 0, width: fw, height: fh };
  let width = fw;
  let height = width / ratio;
  if (height > fh) {
    height = fh;
    width = height * ratio;
  }
  return { x: (fw - width) / 2, y: (fh - height) / 2, width, height };
}

export const CropOverlay = forwardRef<CropOverlayHandle, Props>(
  ({ frameWidth, frameHeight, ratio }, ref) => {
    const x = useSharedValue(0);
    const y = useSharedValue(0);
    const w = useSharedValue(frameWidth);
    const h = useSharedValue(frameHeight);

    // (Re)initialize the crop box whenever the frame or ratio changes.
    useEffect(() => {
      const r = maxRect(ratio, frameWidth, frameHeight);
      x.value = r.x;
      y.value = r.y;
      w.value = r.width;
      h.value = r.height;
    }, [ratio, frameWidth, frameHeight, x, y, w, h]);

    useImperativeHandle(ref, () => ({
      getRect: () => ({ x: x.value, y: y.value, width: w.value, height: h.value }),
    }));

    // Drag the whole box.
    const startX = useSharedValue(0);
    const startY = useSharedValue(0);
    const bodyPan = Gesture.Pan()
      .maxPointers(1)
      .onBegin(() => {
        startX.value = x.value;
        startY.value = y.value;
      })
      .onUpdate((e) => {
        x.value = clamp(startX.value + e.translationX, 0, frameWidth - w.value);
        y.value = clamp(startY.value + e.translationY, 0, frameHeight - h.value);
      });

    const boxStyle = useAnimatedStyle(() => ({
      transform: [{ translateX: x.value }, { translateY: y.value }],
      width: w.value,
      height: h.value,
    }));

    // Dim rectangles around the crop box.
    const dimTop = useAnimatedStyle(() => ({ height: y.value }));
    const dimBottom = useAnimatedStyle(() => ({ top: y.value + h.value }));
    const dimLeft = useAnimatedStyle(() => ({
      top: y.value,
      height: h.value,
      width: x.value,
    }));
    const dimRight = useAnimatedStyle(() => ({
      top: y.value,
      height: h.value,
      left: x.value + w.value,
    }));

    return (
      <Animated.View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Animated.View style={[styles.dim, styles.dimFull, dimTop]} pointerEvents="none" />
        <Animated.View style={[styles.dim, styles.dimFull, dimBottom]} pointerEvents="none" />
        <Animated.View style={[styles.dim, dimLeft]} pointerEvents="none" />
        <Animated.View style={[styles.dim, dimRight]} pointerEvents="none" />

        <GestureDetector gesture={bodyPan}>
          <Animated.View style={[styles.box, boxStyle]}>
            <ThirdsGrid />
            <CornerHandle
              corner="tl"
              frameWidth={frameWidth}
              frameHeight={frameHeight}
              ratio={ratio}
              x={x}
              y={y}
              w={w}
              h={h}
            />
            <CornerHandle
              corner="tr"
              frameWidth={frameWidth}
              frameHeight={frameHeight}
              ratio={ratio}
              x={x}
              y={y}
              w={w}
              h={h}
            />
            <CornerHandle
              corner="bl"
              frameWidth={frameWidth}
              frameHeight={frameHeight}
              ratio={ratio}
              x={x}
              y={y}
              w={w}
              h={h}
            />
            <CornerHandle
              corner="br"
              frameWidth={frameWidth}
              frameHeight={frameHeight}
              ratio={ratio}
              x={x}
              y={y}
              w={w}
              h={h}
            />
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    );
  },
);

CropOverlay.displayName = 'CropOverlay';

function ThirdsGrid() {
  return (
    <>
      <Animated.View style={[styles.gridV, { left: '33.33%' }]} pointerEvents="none" />
      <Animated.View style={[styles.gridV, { left: '66.66%' }]} pointerEvents="none" />
      <Animated.View style={[styles.gridH, { top: '33.33%' }]} pointerEvents="none" />
      <Animated.View style={[styles.gridH, { top: '66.66%' }]} pointerEvents="none" />
    </>
  );
}

type HandleProps = {
  corner: Corner;
  frameWidth: number;
  frameHeight: number;
  ratio: number | null;
  x: ReturnType<typeof useSharedValue<number>>;
  y: ReturnType<typeof useSharedValue<number>>;
  w: ReturnType<typeof useSharedValue<number>>;
  h: ReturnType<typeof useSharedValue<number>>;
};

function CornerHandle({ corner, frameWidth, frameHeight, ratio, x, y, w, h }: HandleProps) {
  const dirX = corner === 'tr' || corner === 'br' ? 1 : -1;
  const dirY = corner === 'bl' || corner === 'br' ? 1 : -1;

  // Anchor = the corner opposite to this handle (stays fixed during resize).
  const ax = useSharedValue(0);
  const ay = useSharedValue(0);

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onBegin(() => {
      ax.value = dirX > 0 ? x.value : x.value + w.value;
      ay.value = dirY > 0 ? y.value : y.value + h.value;
    })
    .onUpdate((e) => {
      // Reconstruct the moving corner's position from the anchor + this gesture's
      // translation, then clamp it inside the frame.
      const movingX = (dirX > 0 ? ax.value + w.value : ax.value - w.value) + e.translationX;
      const movingY = (dirY > 0 ? ay.value + h.value : ay.value - h.value) + e.translationY;
      const px = clamp(movingX, 0, frameWidth);
      const py = clamp(movingY, 0, frameHeight);

      let newW = dirX > 0 ? px - ax.value : ax.value - px;
      let newH = dirY > 0 ? py - ay.value : ay.value - py;

      const maxW = dirX > 0 ? frameWidth - ax.value : ax.value;
      const maxH = dirY > 0 ? frameHeight - ay.value : ay.value;

      if (ratio) {
        // Drive height from width, then clamp both to the frame keeping ratio.
        newW = clamp(newW, MIN, maxW);
        newH = newW / ratio;
        if (newH > maxH) {
          newH = maxH;
          newW = newH * ratio;
        }
        if (newH < MIN) {
          newH = MIN;
          newW = newH * ratio;
        }
      } else {
        newW = clamp(newW, MIN, maxW);
        newH = clamp(newH, MIN, maxH);
      }

      w.value = newW;
      h.value = newH;
      x.value = dirX > 0 ? ax.value : ax.value - newW;
      y.value = dirY > 0 ? ay.value : ay.value - newH;
    });

  const posStyle = {
    top: corner === 'tl' || corner === 'tr' ? -HANDLE / 2 : undefined,
    bottom: corner === 'bl' || corner === 'br' ? -HANDLE / 2 : undefined,
    left: corner === 'tl' || corner === 'bl' ? -HANDLE / 2 : undefined,
    right: corner === 'tr' || corner === 'br' ? -HANDLE / 2 : undefined,
  } as const;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.handleHit, posStyle]}>
        <Animated.View style={styles.handleDot} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  dim: { position: 'absolute', backgroundColor: colors.overlay },
  dimFull: { left: 0, right: 0 },
  box: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  gridV: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.5)' },
  gridH: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.5)' },
  handleHit: {
    position: 'absolute',
    width: HANDLE,
    height: HANDLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: colors.primary,
  },
});
