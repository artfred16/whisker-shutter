import type { RefObject } from 'react';
import type { View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

export type ZoomValues = Record<
  'scale' | 'savedScale' | 'tx' | 'ty' | 'savedTx' | 'savedTy',
  SharedValue<number>
>;
export type MouseZoomOptions = {
  width: number;
  height: number;
  maxScale: number;
  /** Dragging with the left button moves the photo (no tool is using it). */
  dragPans: boolean;
};

/** Phones pinch; only the web version has a mouse. */
export function useMouseZoom(_ref: RefObject<View | null>, _values: ZoomValues, _options: MouseZoomOptions) {}
