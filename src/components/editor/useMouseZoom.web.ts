import { useEffect, useRef, type RefObject } from 'react';
import type { View } from 'react-native';

import { clamp } from '../../utils/geometry';
import type { MouseZoomOptions, ZoomValues } from './useMouseZoom';

/**
 * Wheel (or trackpad pinch) zooms towards the pointer. When zoomed in, dragging moves the
 * photo: with the left button when no tool needs it, with the middle button always.
 */
export function useMouseZoom(ref: RefObject<View | null>, values: ZoomValues, options: MouseZoomOptions) {
  const latest = useRef({ values, options });
  latest.current = { values, options };

  useEffect(() => {
    const el = ref.current as unknown as HTMLElement | null;
    if (!el) return;

    const place = (scale: number, x: number, y: number) => {
      const { values: v, options: o } = latest.current;
      const maxX = ((scale - 1) * o.width) / 2;
      const maxY = ((scale - 1) * o.height) / 2;
      v.scale.value = v.savedScale.value = scale;
      v.tx.value = v.savedTx.value = clamp(x, -maxX, maxX);
      v.ty.value = v.savedTy.value = clamp(y, -maxY, maxY);
      el.style.cursor = scale > 1 && o.dragPans ? 'grab' : '';
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault(); // or a trackpad pinch would zoom the whole page
      const { values: v, options: o } = latest.current;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const from = v.savedScale.value;
      // Browsers report a trackpad pinch as ctrl + wheel, with much smaller steps.
      const step = clamp(e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.002), -0.5, 0.5);
      const to = clamp(from * Math.exp(-step), 1, o.maxScale);
      if (to === from) return;
      const box = el.getBoundingClientRect();
      const px = e.clientX - box.left - box.width / 2;
      const py = e.clientY - box.top - box.height / 2;
      place(
        to,
        px - ((px - v.savedTx.value) * to) / from,
        py - ((py - v.savedTy.value) * to) / from,
      );
    };

    let drag: { id: number; x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      const { values: v, options: o } = latest.current;
      if (e.pointerType !== 'mouse' || v.savedScale.value <= 1) return;
      if (e.button !== 1 && !(e.button === 0 && o.dragPans)) return;
      e.preventDefault(); // the middle button would start the browser's auto-scroll
      drag = { id: e.pointerId, x: e.clientX - v.savedTx.value, y: e.clientY - v.savedTy.value };
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      place(latest.current.values.savedScale.value, e.clientX - drag.x, e.clientY - drag.y);
      el.style.cursor = 'grabbing';
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      el.style.cursor = latest.current.options.dragPans ? 'grab' : '';
    };
    const noAutoScroll = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('mousedown', noAutoScroll);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('mousedown', noAutoScroll);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [ref]);

  // A tool opened or closed: the hand cursor only fits when dragging moves the photo.
  useEffect(() => {
    const el = ref.current as unknown as HTMLElement | null;
    if (el) el.style.cursor = options.dragPans && values.savedScale.value > 1 ? 'grab' : '';
  }, [ref, options.dragPans, values.savedScale]);
}
