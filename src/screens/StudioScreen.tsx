import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image as RNImage,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Alert } from '../utils/alert';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  ColorMatrix,
  Group,
  Image as SkiaImage,
  Path as SkiaPath,
  Circle as SkiaCircle,
  Picture as SkiaPicture,
  Rect as SkiaRect,
  Skia,
  Text as SkiaText,
  type SkFont,
  type SkImage,
} from '@shopify/react-native-skia';
import { Canvas } from '../components/PhotoCanvas';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { Button } from '../components/Button';
import { ColorSwatchRow } from '../components/ColorField';
import { CropOverlay, type CropOverlayHandle } from '../components/CropOverlay';
import { LabeledSlider } from '../components/LabeledSlider';
import { PickPrompt } from '../components/PickPrompt';
import { Segmented, type SegmentOption } from '../components/Segmented';
import { EditorTopBar } from '../components/editor/EditorTopBar';
import { StickerPicker } from '../components/editor/StickerPicker';
import { ToolBar, type ToolId } from '../components/editor/ToolBar';
import { ToolSheet } from '../components/editor/ToolSheet';
import { ZoomPan } from '../components/editor/ZoomPan';
import { useEditorSession, type EditableImage } from '../editor/EditorSession';
import { getProject, saveProject } from '../editor/projectStore';
import { useExport } from '../hooks/useExport';
import { useWideLayout } from '../hooks/useWideLayout';
import { useBackHandler } from '../utils/back';
import { cleanCopy, PRIVACY_NOTE } from '../utils/cleanCopy';
import { convertPhoto } from '../utils/convert';
import { HAS_MOUSE } from '../utils/pointer';
import { useReleaseImage } from '../hooks/useReleaseImage';
import { useKeyboardLift } from '../hooks/useKeyboardLift';
import type { ScreenProps } from '../navigation/types';
import { colors, font, radius, spacing } from '../theme';
import { clamp, fitContain, type Size } from '../utils/geometry';
import { pickFromCamera, pickFromLibrary } from '../utils/media';
import { centerLuminance, imageHasTransparency, loadSkImage, saveSurface, type EncodeFormat } from '../utils/skia';
import { boldFont, FONT_FAMILY, type FontKey, textWidth } from '../utils/fonts';
import { closeOnEnter } from '../utils/closeOnEnter';
import { drawSticker, STICKER_SIZE, stickerPicture, stickerPlace, tidyAngle } from '../utils/stickers';
import { makeOffscreen, releaseImage } from '../utils/surface';
import { NEUTRAL, PRESETS, toMatrix, type Adjustments } from '../utils/colorMatrix';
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

// ---- constants shared with the individual tool screens ----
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
// One row for the three brushes instead of two stacked toggles (saves a row of height).
type BrushMode = 'blur' | 'pixelate' | 'pen';
const BRUSH_MODE_OPTIONS: SegmentOption<BrushMode>[] = [
  { label: 'Blur', value: 'blur' }, { label: 'Pixelate', value: 'pixelate' }, { label: 'Draw', value: 'pen' },
];
const ADJ_KEYS: (keyof Adjustments)[] = ['brightness', 'contrast', 'saturation', 'warmth'];
const ADJ_ICON: Record<keyof Adjustments, keyof typeof Ionicons.glyphMap> = {
  brightness: 'sunny-outline', contrast: 'contrast-outline', saturation: 'water-outline', warmth: 'thermometer-outline',
};
const BRUSH_TOOL_OPTIONS: SegmentOption<'region' | 'pen'>[] = [
  { label: 'Hide area', value: 'region' }, { label: 'Draw', value: 'pen' },
];
const EFFECT_OPTIONS: SegmentOption<BrushEffect>[] = [
  { label: 'Blur', value: 'blur' }, { label: 'Pixelate', value: 'pixelate' },
];
const PRESET_OPTIONS = PRESETS.map((p) => ({ label: p.label, value: p.key }));
const PEN_COLORS = ['#FF5D5D', '#FFBE4F', '#3ECF8E', '#4F8CFF', '#B98CFF', '#FFFFFF', '#111111'];
const TEXT_COLORS = ['#FFFFFF', '#111111', '#FF5D5D', '#FFBE4F', '#3ECF8E', '#4F8CFF'];

const FONT_OPTIONS: SegmentOption<FontKey>[] = [
  { label: 'Sans', value: 'sans' },
  { label: 'Serif', value: 'serif' },
  { label: 'Mono', value: 'mono' },
  { label: 'Rounded', value: 'rounded' },
];
/** A single text, logo or sticker placed on the image. */
type TextItem = {
  id: string;
  kind: 'text' | 'logo' | 'sticker';
  text: string;
  font: FontKey;
  img: SkImage | null; // for logo
  art: string; // for sticker: its id, or an emoji
  angle: number; // for sticker, in degrees
  color: string;
  sizePct: number; // % of min dimension (text) / used for logo width too
  opacity: number; // 5..100
  pos: { x: number; y: number }; // normalized centre
};

/** What every new item starts with, in the middle of the photo. */
const NEW_ITEM = { text: '', font: 'sans', img: null, art: '', color: '#FFFFFF', opacity: 100, angle: 0, pos: { x: 0.5, y: 0.5 } } as const;

type ItemBox = { id: string; kind: TextItem['kind']; x: number; y: number; w: number; h: number; angle: number };

/** The space between a selected item and the line around it. */
const MARGIN = 6;

/** The round handle on the corner of a selected sticker: drag it to resize and turn. */
function handleOf(b: ItemBox): { x: number; y: number } {
  const a = (b.angle * Math.PI) / 180;
  const [dx, dy] = [b.w / 2 + MARGIN, b.h / 2 + MARGIN];
  return {
    x: b.x + b.w / 2 + dx * Math.cos(a) - dy * Math.sin(a),
    y: b.y + b.h / 2 + dx * Math.sin(a) + dy * Math.cos(a),
  };
}

// Cache SkFonts so a drag/typing/slider re-render doesn't rebuild native font
// objects every frame (matchFont is an uncached system FontMgr lookup).
const fontCache = new Map<string, SkFont>();
function itemFont(item: TextItem, minDim: number): SkFont {
  const fontSize = Math.max(1, Math.round((item.sizePct / 100) * minDim));
  const key = `${item.font}_${fontSize}`;
  let f = fontCache.get(key);
  if (!f) {
    f = boldFont(FONT_FAMILY[item.font], fontSize);
    fontCache.set(key, f);
  }
  return f;
}

let textItemCounter = 0;
function newItemId(): string {
  textItemCounter += 1;
  return `it_${Date.now().toString(36)}_${textItemCounter}`;
}

const TOOL_TITLE: Record<ToolId, string> = {
  crop: 'Crop & Rotate', color: 'Color & Filters', blur: 'Blur & Markup',
  text: 'Text & Watermark', sticker: 'Stickers & Emoji', resize: 'Resize & Format',
};

function signed(v: number): string {
  const r = Math.round(v);
  return r > 0 ? `+${r}` : `${r}`;
}
function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default function StudioScreen({ navigation, route }: ScreenProps<'Studio'>) {
  const session = useEditorSession();
  const { busy: exporting, save } = useExport();
  const image = session.image;
  const { wide, panelWidth } = useWideLayout();

  const projectIdParam = route.params?.projectId;
  // Stays null until the resume actually succeeds, so an exit during/after a
  // failed load can't overwrite the target project with a stale session.
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [loadingProject, setLoadingProject] = useState<boolean>(!!projectIdParam);
  const [saving, setSaving] = useState(false);

  const [baseImg, setBaseImg] = useState<SkImage | null>(null);
  useReleaseImage(baseImg);
  const [loading, setLoading] = useState(false);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [applying, setApplying] = useState(false);
  const frameRef = useRef<Size>({ width: 0, height: 0 });
  const savingRef = useRef(false);
  /** Whether the open tool has changes that are not applied. Set below, where the tools are. */
  const toolChangedRef = useRef<() => boolean>(() => false);
  const dropToolRef = useRef(false);
  // The persisted working-image uri (on load / last save). If the session image
  // still equals this, nothing changed and we skip re-saving on exit.
  const baselineUriRef = useRef<string | null>(null);

  // On open: resume a saved project by id, or start a fresh session otherwise.
  useEffect(() => {
    let alive = true;
    if (projectIdParam) {
      setLoadingProject(true);
      getProject(projectIdParam)
        .then((p) => {
          if (!alive) return;
          if (p) {
            session.load(p.original, p.current);
            setCurrentProjectId(p.id);
            baselineUriRef.current = p.current.uri;
          } else {
            // Project's files went missing — start clean rather than showing a
            // stale leftover session.
            session.end();
            setCurrentProjectId(null);
          }
        })
        .catch((e) => {
          // A failed load must clear the leftover session, or an exit would save
          // the previous project's pixels under this project's id.
          if (alive) {
            session.end();
            setCurrentProjectId(null);
          }
          Alert.alert('Could not open project', messageOf(e));
        })
        .finally(() => alive && setLoadingProject(false));
    } else {
      session.end();
      setCurrentProjectId(null);
    }
    return () => {
      alive = false;
    };
    // Run once on mount; the route param is fixed for this screen instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save the project on ANY exit — the X, Android hardware back, or iOS
  // swipe-back all go through beforeRemove. On failure we stay put so edits
  // aren't lost. A savingRef guard prevents a double-save on rapid exits.
  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', (e) => {
      if (savingRef.current) return; // already saved → allow the re-dispatched leave
      // The X and iOS swipe-back also work with a tool open. Back closes the tool first.
      if (!dropToolRef.current && toolChangedRef.current()) {
        e.preventDefault();
        Alert.alert('Leave without applying?', 'Your last changes are not applied yet, and will be lost. Everything before them is saved.', [
          { text: 'Keep editing', style: 'cancel' },
          {
            text: 'Leave',
            style: 'destructive',
            onPress: () => {
              dropToolRef.current = true;
              navigation.dispatch(e.data.action);
            },
          },
        ]);
        return;
      }
      const cur = session.image;
      const orig = session.original;
      if (!cur || !orig) return; // nothing to save → allow leave
      // Resumed project that wasn't edited → don't re-save (would reset its
      // step count / date and re-sort it to the top).
      if (currentProjectId && cur.uri === baselineUriRef.current) return;
      e.preventDefault();
      savingRef.current = true;
      setSaving(true);
      saveProject({ id: currentProjectId, current: cur, original: orig, steps: session.steps })
        .then((saved) => {
          setCurrentProjectId(saved.id);
          baselineUriRef.current = saved.current.uri;
          navigation.dispatch(e.data.action);
        })
        .catch((err) => {
          savingRef.current = false;
          dropToolRef.current = false;
          setSaving(false);
          // Browsers can refuse to keep anything, and a full phone fails every time: there must be a way out.
          Alert.alert('Could not save project', `${messageOf(err)}\n\nYour edits are still here.`, [
            { text: 'Keep editing', style: 'cancel' },
            {
              text: 'Leave without saving',
              style: 'destructive',
              onPress: () => {
                savingRef.current = true;
                navigation.dispatch(e.data.action);
              },
            },
          ]);
        });
    });
    return unsub;
  }, [navigation, session, currentProjectId]);

  const onClose = useCallback(() => navigation.goBack(), [navigation]);

  // Color
  const [adj, setAdj] = useState<Adjustments>(NEUTRAL);
  const [adjKey, setAdjKey] = useState<keyof Adjustments>('brightness');
  const [presetKey, setPresetKey] = useState('none');
  // Blur / markup
  const [bTool, setBTool] = useState<'region' | 'pen'>('region');
  const [effect, setEffect] = useState<BrushEffect>('blur');
  const [strength, setStrength] = useState(55);
  // Small enough to cover one line of text (a card number) on a screenshot.
  const [brush, setBrush] = useState(24);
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
  // Text / watermark — multiple draggable items placed directly on the canvas.
  const [items, setItems] = useState<TextItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null); // text being typed on the canvas
  const boxesRef = useRef<ItemBox[]>([]);
  const grabRef = useRef<{ id: string; offX: number; offY: number; turn?: { reach: number; size: number; angle: number } } | null>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;
  // While typing, the on-screen keyboard shrinks the layout; freeze the preview
  // size so the canvas doesn't scale down ("zoom out") when the keyboard opens.
  const editingRef = useRef(false);
  editingRef.current = editingId !== null;
  const inputRef = useRef<TextInput>(null);
  const lift = useKeyboardLift(inputRef, editingId);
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
      .then((img) => (alive ? setBaseImg(img) : releaseImage(img)))
      .catch((e) => Alert.alert('Could not load image', messageOf(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [image?.uri]);

  const matrix = useMemo(() => toMatrix(adj), [adj]);
  const strengthToAmount = useCallback(
    (s: number) => (effect === 'blur' ? 4 + (s / 100) * 40 : 6 + (s / 100) * 54),
    [effect],
  );
  // Debounce the (expensive) effect image so dragging the
  // strength slider doesn't recompute a whole-image blur/pixelate every frame.
  const [debouncedStrength, setDebouncedStrength] = useState(55);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedStrength(strength), 110);
    return () => clearTimeout(t);
  }, [strength]);
  const effImg = useMemo(
    () =>
      activeTool === 'blur' && baseImg
        ? makeEffectPreview(baseImg, effect, strengthToAmount(debouncedStrength))
        : null,
    [activeTool, baseImg, effect, debouncedStrength, strengthToAmount],
  );
  useReleaseImage(effImg);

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
  // Commit only on a successful drag end; clear on any finalize (incl. cancel).
  const commitStroke = useCallback(() => {
    const c = currentRef.current;
    if (c && c.points.length > 0) setStrokes((s) => [...s, c]);
  }, []);
  const clearCurrent = useCallback(() => {
    currentRef.current = null;
    setCurrent(null);
  }, []);
  const touchDown = useSharedValue({ x: 0, y: 0 });
  const drawGesture = useMemo(
    () =>
      Gesture.Pan()
        .maxPointers(1)
        // Require a small drag: a tap (or the first finger of a pinch / a
        // double-tap-to-reset) must NOT deposit a stray stroke. Commit only on a
        // *successful* end — an active drag cancelled by a 2nd finger (to pinch)
        // fires onEnd with success=false and must be discarded, not committed.
        .minDistance(6)
        // Start where the finger touched down. By the time the drag is recognised it can be
        // far away, and the part in between would stay readable.
        .onBegin((e) => {
          touchDown.value = { x: e.x, y: e.y };
        })
        .onStart((e) => {
          runOnJS(startStroke)(touchDown.value.x, touchDown.value.y);
          runOnJS(appendStroke)(e.x, e.y);
        })
        .onUpdate((e) => runOnJS(appendStroke)(e.x, e.y))
        .onEnd((_e, success) => {
          if (success) runOnJS(commitStroke)();
        })
        .onFinalize(() => runOnJS(clearCurrent)()),
    [touchDown, startStroke, appendStroke, commitStroke, clearCurrent],
  );

  // ---- text/logo: select + drag + inline-edit items on the canvas ----
  const hitAt = useCallback((x: number, y: number): ItemBox | null => {
    const boxes = boxesRef.current;
    const pad = 14;
    for (let i = boxes.length - 1; i >= 0; i -= 1) {
      const b = boxes[i];
      const a = (-b.angle * Math.PI) / 180;
      const [dx, dy] = [x - (b.x + b.w / 2), y - (b.y + b.h / 2)];
      if (Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= b.w / 2 + pad && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= b.h / 2 + pad) {
        return b;
      }
    }
    return null;
  }, []);
  const grabStart = useCallback(
    (x: number, y: number) => {
      const chosen = boxesRef.current.find((b) => b.id === selectedRef.current);
      if (chosen?.kind === 'sticker') {
        const corner = handleOf(chosen);
        const [dx, dy] = [x - (chosen.x + chosen.w / 2), y - (chosen.y + chosen.h / 2)];
        const reach = Math.hypot(dx, dy);
        // On a small sticker the handle must leave room to grab the sticker itself.
        if (Math.hypot(x - corner.x, y - corner.y) < Math.min(28, chosen.w * 0.45 + MARGIN)) {
          grabRef.current = {
            id: chosen.id, offX: 0, offY: 0,
            turn: { reach, size: (chosen.w / Math.min(frameRef.current.width, frameRef.current.height)) * 100, angle: chosen.angle - (Math.atan2(dy, dx) * 180) / Math.PI },
          };
          return;
        }
      }
      const b = hitAt(x, y);
      setSelectedId(b?.id ?? null);
      setEditingId(null); // dragging never edits
      grabRef.current = b ? { id: b.id, offX: x - (b.x + b.w / 2), offY: y - (b.y + b.h / 2) } : null;
    },
    [hitAt],
  );
  const grabMove = useCallback((x: number, y: number) => {
    const g = grabRef.current;
    const frame = frameRef.current;
    if (!g || frame.width < 1) return;
    const { turn } = g;
    if (turn) {
      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== g.id) return it;
          const [dx, dy] = [x - it.pos.x * frame.width, y - it.pos.y * frame.height];
          return {
            ...it,
            sizePct: clamp((turn.size * Math.hypot(dx, dy)) / Math.max(1, turn.reach), STICKER_SIZE.min, STICKER_SIZE.max),
            angle: tidyAngle(turn.angle + (Math.atan2(dy, dx) * 180) / Math.PI),
          };
        }),
      );
      return;
    }
    const cx = (x - g.offX) / frame.width;
    const cy = (y - g.offY) / frame.height;
    setItems((prev) =>
      prev.map((it) =>
        it.id === g.id ? { ...it, pos: { x: clamp(cx, 0.02, 0.98), y: clamp(cy, 0.02, 0.98) } } : it,
      ),
    );
  }, []);
  const grabEnd = useCallback(() => {
    grabRef.current = null;
  }, []);
  // Tapping a text item opens it for inline editing; tapping a logo just selects it.
  const tapSelect = useCallback(
    (x: number, y: number) => {
      const b = hitAt(x, y);
      setSelectedId(b?.id ?? null);
      setEditingId(b && b.kind === 'text' ? b.id : null);
    },
    [hitAt],
  );

  const textGesture = useMemo(() => {
    const pan = Gesture.Pan()
      .maxPointers(1)
      .minDistance(6)
      // What is under the finger when it touches down, not where the drag was noticed.
      .onBegin((e) => {
        touchDown.value = { x: e.x, y: e.y };
      })
      .onStart(() => runOnJS(grabStart)(touchDown.value.x, touchDown.value.y))
      .onUpdate((e) => runOnJS(grabMove)(e.x, e.y))
      .onFinalize(() => runOnJS(grabEnd)());
    const tap = Gesture.Tap()
      .maxDuration(250)
      .onEnd((e, success) => {
        if (success) runOnJS(tapSelect)(e.x, e.y);
      });
    return Gesture.Exclusive(pan, tap);
  }, [touchDown, grabStart, grabMove, grabEnd, tapSelect]);

  // White text vanished on light photos (receipts, documents): default to whichever of
  // white/black contrasts with the middle of this photo, where new text lands.
  const readableTextColor = useCallback(
    () => (baseImg && centerLuminance(baseImg) > 0.6 ? '#111111' : '#FFFFFF'),
    [baseImg],
  );
  const addText = useCallback(() => {
    const id = newItemId();
    const color = readableTextColor();
    setItems((prev) => [
      ...prev,
      { ...NEW_ITEM, id, kind: 'text', color, sizePct: 8 },
    ]);
    setSelectedId(id);
    setEditingId(id); // open the keyboard to type right away
  }, [readableTextColor]);
  const addLogo = useCallback(async () => {
    const picked = await pickFromLibrary();
    if (!picked) return;
    try {
      const img = await loadSkImage(picked.uri);
      const id = newItemId();
      setItems((prev) => [
        ...prev,
        { ...NEW_ITEM, id, kind: 'logo', img, sizePct: 24 },
      ]);
      setSelectedId(id);
    } catch (e) {
      Alert.alert('Could not load logo', messageOf(e));
    }
  }, []);
  const addSticker = useCallback((art: string) => {
    try {
      stickerPicture(art);
    } catch (e) {
      Alert.alert('Could not add this', messageOf(e));
      return;
    }
    const id = newItemId();
    setItems((prev) => {
      // Not exactly on top of the last one.
      const step = (prev.length % 5) * 0.06;
      return [...prev, { ...NEW_ITEM, id, kind: 'sticker', art, sizePct: STICKER_SIZE.start, pos: { x: 0.5 + step, y: 0.5 + step } }];
    });
    setSelectedId(id);
  }, []);
  const updateItem = useCallback((id: string, patch: Partial<TextItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);
  const deleteItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
    setSelectedId((cur) => (cur === id ? null : cur));
    setEditingId((cur) => (cur === id ? null : cur));
  }, []);

  // ---- tool open / cancel ----
  const openTool = useCallback(
    (id: ToolId) => {
      // Re-tapping the active tool must not wipe in-progress edits.
      if (id === activeTool) return;
      if (id === 'color') { setAdj(NEUTRAL); setPresetKey('none'); setAdjKey('brightness'); }
      if (id === 'blur') { setStrokes([]); setCurrent(null); currentRef.current = null; setBTool('region'); }
      if (id === 'text') {
        // Start with one empty text box, focused and ready to type — nothing is
        // committed until the user actually types.
        const tid = newItemId();
        setItems([
          { ...NEW_ITEM, id: tid, kind: 'text', color: readableTextColor(), sizePct: 8 },
        ]);
        setSelectedId(tid);
        setEditingId(tid);
      }
      if (id === 'sticker') { setItems([]); setSelectedId(null); }
      if (id === 'crop') { setCropImg(image); setRatioKey('free'); }
      if (id === 'resize') { setFormat('jpeg'); setQuality(90); setScale(100); }
      setActiveTool(id);
    },
    [image, activeTool, readableTextColor],
  );
  const cancelTool = useCallback(() => {
    setActiveTool(null);
    setCropImg(null);
    setStrokes([]);
    setCurrent(null);
    currentRef.current = null;
    setItems([]);
    setSelectedId(null);
    setEditingId(null);
    grabRef.current = null;
  }, []);

  // Back with a tool open closes the tool (like its ✕) instead of leaving the Studio.
  useBackHandler(activeTool !== null, () => {
    if (!applying) cancelTool();
  });

  // ---- global undo/redo ----
  // The top-bar Undo/Redo work everywhere. Inside a tool they step through that tool's
  // own changes (strokes, text items, crop transforms, sliders, presets); with nothing
  // left in the tool, Undo closes it and steps back through the committed edits.
  type ToolSnap = {
    adj: Adjustments; presetKey: string; strength: number; strokes: Stroke[]; items: TextItem[];
    cropImg: EditableImage | null; ratioKey: RatioKey; format: OutFormat; quality: number; scale: number;
  };
  const snap = useMemo<ToolSnap>(
    () => ({ adj, presetKey, strength, strokes, items, cropImg, ratioKey, format, quality, scale }),
    [adj, presetKey, strength, strokes, items, cropImg, ratioKey, format, quality, scale],
  );
  const hist = useRef<{ tool: ToolId | null; past: ToolSnap[]; future: ToolSnap[]; last: ToolSnap | null; t: number }>(
    { tool: null, past: [], future: [], last: null, t: 0 },
  );
  const [, setHistVersion] = useState(0);
  useEffect(() => {
    const h = hist.current;
    if (activeTool !== h.tool) {
      // A tool opened, closed or switched: its history starts fresh.
      h.tool = activeTool; h.past = []; h.future = []; h.last = activeTool ? snap : null; h.t = 0;
      setHistVersion((v) => v + 1);
      return;
    }
    if (!activeTool || !h.last || sameSnap(h.last, snap)) { h.last = snap; return; }
    const now = Date.now();
    // Discrete actions are one step each; slider drags and typing within 600ms merge
    // into one step so Undo doesn't crawl back one pixel or letter at a time.
    const discrete =
      h.last.strokes !== snap.strokes || h.last.cropImg !== snap.cropImg || h.last.ratioKey !== snap.ratioKey ||
      h.last.format !== snap.format || h.last.presetKey !== snap.presetKey || h.last.items.length !== snap.items.length;
    if (discrete || h.past.length === 0 || now - h.t > 600) h.past.push(h.last);
    h.future = [];
    h.t = now;
    h.last = snap;
    setHistVersion((v) => v + 1);
  }, [activeTool, snap]);

  // Strokes are kept in on-screen pixels. When the preview changes size (a browser window
  // being resized), scale them along, including the ones Undo can bring back.
  const strokeFrameRef = useRef(0);
  useEffect(() => {
    const width = frameRef.current.width;
    const by = strokeFrameRef.current > 0 ? width / strokeFrameRef.current : 1;
    if (width < 1) return;
    strokeFrameRef.current = width;
    if (activeTool !== 'blur' || by === 1) return;
    const h = hist.current;
    const seen = new Map<Stroke[], Stroke[]>();
    const scaled = (list: Stroke[]) => {
      if (!seen.has(list)) seen.set(list, scaleStrokes(list, by));
      return seen.get(list)!;
    };
    h.past = h.past.map((x) => ({ ...x, strokes: scaled(x.strokes) }));
    h.future = h.future.map((x) => ({ ...x, strokes: scaled(x.strokes) }));
    if (h.last) h.last = { ...h.last, strokes: scaled(h.last.strokes) };
    setStrokes(scaled);
  });

  const restoreSnap = useCallback((x: ToolSnap) => {
    hist.current.last = x;
    setAdj(x.adj); setPresetKey(x.presetKey); setStrength(x.strength); setStrokes(x.strokes); setItems(x.items);
    setCropImg(x.cropImg); setRatioKey(x.ratioKey); setFormat(x.format); setQuality(x.quality); setScale(x.scale);
    currentRef.current = null; setCurrent(null);
    setEditingId(null);
    setSelectedId((id) => (id && x.items.some((it) => it.id === id) ? id : null));
    setHistVersion((v) => v + 1);
  }, []);

  const toolPast = activeTool ? hist.current.past.length : 0;
  const toolFuture = activeTool ? hist.current.future.length : 0;
  toolChangedRef.current = () => {
    if (!activeTool || applying) return false;
    if (activeTool === 'crop') {
      const rect = overlayRef.current?.getRect();
      const frame = frameRef.current;
      return toolPast > 0 || (!!rect && (rect.width < frame.width - 1 || rect.height < frame.height - 1));
    }
    if (activeTool === 'blur') return strokes.length > 0;
    if (activeTool === 'text' || activeTool === 'sticker') return items.some((it) => it.kind !== 'text' || it.text.trim().length > 0);
    return toolPast > 0;
  };
  // Projects are saved when Studio closes. Closing or reloading the browser tab is too sudden for that.
  const unsavedEdits = baselineUriRef.current ? image?.uri !== baselineUriRef.current : session.steps > 0;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const warn = (e: BeforeUnloadEvent) => {
      if (unsavedEdits || toolChangedRef.current()) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsavedEdits]);
  const globalUndo = useCallback(() => {
    const h = hist.current;
    if (activeTool) {
      const prev = h.past.pop();
      if (prev && h.last) { h.future.push(h.last); restoreSnap(prev); return; }
      cancelTool(); // nothing to undo inside the tool: leave it and undo the last edit
    }
    if (session.canUndo) session.undo();
  }, [activeTool, cancelTool, restoreSnap, session]);
  const globalRedo = useCallback(() => {
    const h = hist.current;
    if (activeTool) {
      const next = h.future.pop();
      if (next && h.last) { h.past.push(h.last); restoreSnap(next); return; }
      if (h.past.length > 0) return; // don't throw away unapplied tool changes
      cancelTool();
    }
    if (session.canRedo) session.redo();
  }, [activeTool, cancelTool, restoreSnap, session]);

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

  // ---- per-tool full-resolution producers ----
  const produceActiveTool = useCallback(async (): Promise<EditableImage> => {
    if (activeTool === 'color') {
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
      // Preserve transparency (PNG) only when the image really has transparent
      // pixels; otherwise JPEG keeps photos small.
      const fmt = imageHasTransparency(baseImg) ? 'png' : 'jpeg';
      return { uri: saveSurface(surface, fmt, 95), width: w, height: h };
    }
    if (activeTool === 'blur') {
      if (!baseImg) throw new Error('Image is not ready yet.');
      const frame = frameRef.current;
      const all = current ? [...strokes, current] : strokes;
      if (all.length === 0) throw new Error('Draw on the image first.');
      // Recompute the effect at the current strength so Apply matches the slider.
      const finalEff = makeEffectImage(baseImg, effect, strengthToAmount(strength));
      const uri = renderRetouch(baseImg, finalEff, frame, all);
      releaseImage(finalEff);
      return { uri, width: baseImg.width(), height: baseImg.height() };
    }
    if (activeTool === 'text' || activeTool === 'sticker') {
      if (!baseImg) throw new Error('Image is not ready yet.');
      const W = baseImg.width();
      const H = baseImg.height();
      const surface = makeOffscreen(W, H);
      if (!surface) throw new Error('Could not allocate a canvas for this image.');
      const canvas = surface.getCanvas();
      canvas.drawImage(baseImg, 0, 0);
      const minDim = Math.min(W, H);
      for (const it of items) {
        const cx = it.pos.x * W;
        const cy = it.pos.y * H;
        if (it.kind === 'text' && it.text.trim().length > 0) {
          const skFont = itemFont(it, minDim);
          const metrics = skFont.getMetrics();
          const tw = textWidth(skFont, it.text);
          const th = metrics.descent - metrics.ascent;
          const paint = Skia.Paint();
          paint.setColor(Skia.Color(it.color));
          paint.setAlphaf(it.opacity / 100);
          canvas.drawText(it.text, cx - tw / 2, cy - th / 2 - metrics.ascent, paint, skFont);
        } else if (it.kind === 'logo' && it.img) {
          const lw = Math.min((it.sizePct / 100) * W * 3, W * 0.95);
          const lh = lw * (it.img.height() / it.img.width());
          const paint = Skia.Paint();
          paint.setAlphaf(it.opacity / 100);
          canvas.drawImageRect(
            it.img,
            Skia.XYWHRect(0, 0, it.img.width(), it.img.height()),
            Skia.XYWHRect(cx - lw / 2, cy - lh / 2, lw, lh),
            paint,
          );
        } else if (it.kind === 'sticker') {
          drawSticker(canvas, it, W, H);
        }
      }
      surface.flush();
      return { uri: saveSurface(surface, 'png'), width: W, height: H };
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
      // Keep alpha (PNG) if the source has transparency. When the Skia decode
      // isn't ready (baseImg null — e.g. a HEIC source Skia can't decode, which is
      // always opaque), fall back to the crop source's extension.
      const cropHasAlpha = baseImg ? imageHasTransparency(baseImg) : /\.(png|webp)$/i.test(src.uri);
      const saved = await rendered.saveAsync({
        format: cropHasAlpha ? SaveFormat.PNG : SaveFormat.JPEG,
        compress: 0.95,
      });
      return { uri: saved.uri, width: saved.width, height: saved.height };
    }
    // resize / format
    if (!image) throw new Error('No image selected.');
    const width = Math.max(1, Math.round(image.width * (scale / 100)));
    return convertPhoto(image.uri, { format, quality, width: scale < 100 ? width : undefined });
  }, [activeTool, baseImg, matrix, effect, strength, strengthToAmount, strokes, current, items, cropImg, image, scale, format, quality]);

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

  if (loadingProject) {
    return (
      <View style={[styles.root, styles.loadingFull]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  if (!image) {
    return (
      <PickPrompt
        title="New project"
        subtitle="Pick one photo, then crop, color, blur, add text or stickers and export — every edit stacks on the last."
        onLibrary={startFromLibrary}
        onCamera={startFromCamera}
        onClose={() => navigation.goBack()}
      />
    );
  }

  const previewImage = activeTool === 'crop' && cropImg ? cropImg : image;
  const fit = fitContain(previewImage.width / previewImage.height, box.width, box.height, spacing.md);
  frameRef.current = fit;
  const dw = fit.width;
  const dh = fit.height;

  // The text item currently being typed on the canvas (if any).
  const editingItem =
    activeTool === 'text' && editingId
      ? items.find((it) => it.id === editingId && it.kind === 'text') ?? null
      : null;
  const editFontSize = editingItem ? Math.max(10, (editingItem.sizePct / 100) * Math.min(dw, dh)) : 0;

  // While a tool is mid-edit the working image must stay put: locking history and
  // "Change photo" prevents committing an edit built from a since-changed image.
  const toolActive = activeTool !== null;

  const canApply =
    activeTool === 'crop'
      ? !!cropImg && !cropBusy
      : activeTool === 'resize'
        ? true
        : activeTool === 'blur'
          ? !!baseImg && (strokes.length > 0 || current !== null)
          : activeTool === 'text'
            ? !!baseImg &&
              items.some(
                (it) =>
                  (it.kind === 'text' && it.text.trim().length > 0) ||
                  (it.kind === 'logo' && !!it.img),
              )
            : activeTool === 'sticker'
              ? !!baseImg && items.length > 0
            : !!baseImg; // color

  return (
    <View style={styles.root}>
      <EditorTopBar
        onClose={onClose}
        onUndo={globalUndo}
        onRedo={globalRedo}
        onReset={session.reset}
        // With no edits this can be the original file, which still has its location. A reopened
        // project also counts from 0, so an edited photo may be written once more.
        onExport={() => save(async () => (session.steps === 0 ? cleanCopy(image.uri) : image.uri))}
        canUndo={toolActive ? toolPast > 0 || session.canUndo : session.canUndo}
        canRedo={toolActive ? toolFuture > 0 || (toolPast === 0 && session.canRedo) : session.canRedo}
        canReset={session.steps > 0 && !toolActive}
        exporting={exporting}
        locked={toolActive}
      />

      <View style={styles.infoRow}>
        <Text style={styles.info}>
          {session.steps === 0 ? 'Original' : `${session.steps} edit${session.steps === 1 ? '' : 's'}`}
          {'  ·  '}
          {previewImage.width}×{previewImage.height}
        </Text>
        {!toolActive && (
          <Pressable onPress={startFromLibrary} hitSlop={8}>
            <Text style={styles.change}>Change photo</Text>
          </Pressable>
        )}
      </View>
      {!toolActive && <Text style={styles.privacy}>{PRIVACY_NOTE}</Text>}

      <View style={[styles.body, wide && styles.bodyWide]}>
      <View
        style={styles.stage}
        onLayout={(e) => {
          // Ignore the keyboard-driven shrink while editing so the preview keeps
          // its size and zoom state.
          if (!editingRef.current) setBox(e.nativeEvent.layout);
        }}
      >
        {dw > 1 && dh > 1 && (
          <View style={{ transform: [{ translateY: -lift }] }}>
          <ZoomPan width={dw} height={dh} resetKey={previewImage.uri} dragPans={!activeTool}>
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
            ) : activeTool === 'text' || activeTool === 'sticker' ? (
              <View style={{ width: dw, height: dh }}>
                <Canvas style={{ width: dw, height: dh }}>{renderCanvasLayer()}</Canvas>
                {/* Transparent gesture layer for select/drag; the input (below) sits on top when editing. */}
                <GestureDetector gesture={textGesture}>
                  <View style={StyleSheet.absoluteFill} />
                </GestureDetector>
                {editingItem && (
                  <TextInput
                    ref={inputRef}
                    value={editingItem.text}
                    onChangeText={(t) => updateItem(editingItem.id, { text: t })}
                    autoFocus
                    selectTextOnFocus
                    returnKeyType="done"
                    blurOnSubmit
                    onSubmitEditing={() => setEditingId(null)}
                    onBlur={() => setEditingId(null)}
                    onKeyPress={closeOnEnter}
                    placeholder="Type…"
                    placeholderTextColor="rgba(180,180,180,0.7)"
                    style={[
                      styles.canvasInput,
                      {
                        left: editingItem.pos.x * dw - dw / 2,
                        top: editingItem.pos.y * dh - editFontSize * 0.72,
                        width: dw,
                        fontSize: editFontSize,
                        color: editingItem.color,
                        fontFamily: FONT_FAMILY[editingItem.font],
                      },
                    ]}
                  />
                )}
              </View>
            ) : (
              <View style={{ width: dw, height: dh }}>
                <Canvas style={{ width: dw, height: dh }}>{renderCanvasLayer()}</Canvas>
              </View>
            )}
          </ZoomPan>
          </View>
        )}
        {loading && (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator color={colors.text} />
          </View>
        )}
        {activeTool === 'blur' && strokes.length === 0 && !current && (
          <View style={styles.stageHint} pointerEvents="none">
            <Text style={styles.stageHintText}>
              {bTool === 'pen' ? 'Draw on the photo' : 'Paint over what to hide'} · {HAS_MOUSE ? 'scroll' : 'pinch'} to zoom
            </Text>
          </View>
        )}
        {cropBusy && (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator color={colors.text} />
          </View>
        )}
      </View>

      <View style={wide && [styles.panel, { width: panelWidth }]}>
      {activeTool && (
        <ToolSheet
          side={wide}
          title={TOOL_TITLE[activeTool]}
          onApply={applyTool}
          onCancel={cancelTool}
          applying={applying}
          applyDisabled={!canApply}
        >
          {renderPanel()}
        </ToolSheet>
      )}

      {/* The tool sheet replaces the bar while a tool is open (its ✕/✓ sit at the bottom). */}
      {!activeTool && <ToolBar active={activeTool} onSelect={openTool} side={wide} />}
      </View>
      </View>

      {saving && (
        <View style={styles.savingOverlay}>
          <ActivityIndicator color={colors.text} />
          <Text style={styles.savingText}>Saving project…</Text>
        </View>
      )}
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
            // Clip the effect image to the brushed strokes' outline so it shows
            // ONLY where the user painted (matches the exported result).
            <Group clip={buildMaskClip(maskStrokes)}>
              <SkiaImage image={effImg} x={0} y={0} width={dw} height={dh} fit="fill" />
            </Group>
          )}
          {penStrokes.map((st, i) => (
            <SkiaPath key={`p${i}`} path={buildPath(st.points)} style="stroke" strokeWidth={st.width} strokeCap="round" strokeJoin="round" color={st.color} />
          ))}
        </>
      );
    }
    if (activeTool === 'text' || activeTool === 'sticker') {
      const minDim = Math.min(dw, dh);
      const boxes: ItemBox[] = [];
      const els: React.ReactNode[] = [];
      for (const it of items) {
        const cx = it.pos.x * dw;
        const cy = it.pos.y * dh;
        if (it.kind === 'sticker') {
          const { side } = stickerPlace(it, dw, dh);
          boxes.push({ id: it.id, kind: 'sticker', x: cx - side / 2, y: cy - side / 2, w: side, h: side, angle: it.angle });
          els.push(
            <Group
              key={it.id}
              transform={[{ translateX: cx }, { translateY: cy }, { rotate: (it.angle * Math.PI) / 180 }, { scale: side / 100 }, { translateX: -50 }, { translateY: -50 }]}
            >
              <SkiaPicture picture={stickerPicture(it.art)} />
            </Group>,
          );
        } else if (it.kind === 'text') {
          const skFont = itemFont(it, minDim);
          const metrics = skFont.getMetrics();
          const tw = textWidth(skFont, it.text || ' ');
          const th = metrics.descent - metrics.ascent;
          boxes.push({ id: it.id, kind: 'text', x: cx - tw / 2, y: cy - th / 2, w: tw, h: th, angle: 0 });
          // While editing this item, the native TextInput shows the text instead.
          if (it.text.trim().length > 0 && it.id !== editingId) {
            els.push(
              <Group key={it.id} opacity={it.opacity / 100}>
                <SkiaText x={cx - tw / 2} y={cy - th / 2 - metrics.ascent} text={it.text} font={skFont} color={it.color} />
              </Group>,
            );
          }
        } else if (it.img) {
          const lw = Math.min((it.sizePct / 100) * dw * 3, dw * 0.95);
          const lh = lw * (it.img.height() / it.img.width());
          boxes.push({ id: it.id, kind: 'logo', x: cx - lw / 2, y: cy - lh / 2, w: lw, h: lh, angle: 0 });
          els.push(
            <Group key={it.id} opacity={it.opacity / 100}>
              <SkiaImage image={it.img} x={cx - lw / 2} y={cy - lh / 2} width={lw} height={lh} fit="fill" />
            </Group>,
          );
        }
      }
      // Side-effect during render is OK for a ref (used by the gesture hit-test).
      boxesRef.current = boxes;
      const sel = boxes.find((b) => b.id === selectedId);
      return (
        <>
          {base}
          {els}
          {sel && (
            <Group origin={{ x: sel.x + sel.w / 2, y: sel.y + sel.h / 2 }} transform={[{ rotate: (sel.angle * Math.PI) / 180 }]}>
              <SkiaRect x={sel.x - MARGIN} y={sel.y - MARGIN} width={sel.w + 2 * MARGIN} height={sel.h + 2 * MARGIN} style="stroke" strokeWidth={2} color={colors.primary} />
            </Group>
          )}
          {sel?.kind === 'sticker' && (
            <>
              <SkiaCircle c={handleOf(sel)} r={11} color="#FFFFFF" />
              <SkiaCircle c={handleOf(sel)} r={8} color={colors.primary} />
            </>
          )}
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
          {/* One slider at a time (pick which below) keeps the photo large while adjusting. */}
          <LabeledSlider
            key={adjKey}
            label={adjKey[0].toUpperCase() + adjKey.slice(1)}
            value={adj[adjKey]}
            min={-100}
            max={100}
            format={signed}
            onChange={(v) => { setAdj((a) => ({ ...a, [adjKey]: v })); setPresetKey('custom'); }}
            resetTo={0}
          />
          <View style={styles.adjRow}>
            {ADJ_KEYS.map((k) => {
              const on = k === adjKey;
              const changed = Math.round(adj[k]) !== 0;
              return (
                <Pressable key={k} onPress={() => setAdjKey(k)} style={[styles.adjBtn, on && styles.adjBtnOn]} accessibilityLabel={k} accessibilityState={{ selected: on }}>
                  <Ionicons name={ADJ_ICON[k]} size={20} color={on ? '#26150A' : colors.text} />
                  <Text style={[styles.adjLabel, on && styles.adjLabelOn]} numberOfLines={1} adjustsFontSizeToFit>
                    {k[0].toUpperCase() + k.slice(1)}{changed ? ` ${signed(adj[k])}` : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      );
    }
    if (activeTool === 'blur') {
      return (
        <>
          <View style={styles.inlineRow}>
            <View style={styles.grow}>
              <Segmented
                options={BRUSH_MODE_OPTIONS}
                value={bTool === 'pen' ? 'pen' : effect}
                onChange={(m) => { if (m === 'pen') setBTool('pen'); else { setBTool('region'); setEffect(m); } }}
              />
            </View>
            <IconButton icon="arrow-undo-outline" label="Undo" onPress={globalUndo} disabled={toolPast === 0} />
            <IconButton icon="trash-outline" label="Clear strokes" onPress={() => { currentRef.current = null; setCurrent(null); setStrokes([]); }} disabled={strokes.length === 0 && !current} />
          </View>
          {bTool === 'region' ? (
            <>
              <LabeledSlider label={effect === 'blur' ? 'Blur strength' : 'Pixel size'} value={strength} min={0} max={100} format={(v) => `${Math.round(v)}%`} onChange={setStrength} resetTo={55} />
              <LabeledSlider label="Brush size" value={brush} min={10} max={90} format={(v) => `${Math.round(v)}px`} onChange={setBrush} resetTo={24} />
            </>
          ) : (
            <>
              <ColorSwatchRow value={penColor} presets={PEN_COLORS} onChange={setPenColor} />
              <LabeledSlider label="Brush size" value={brush} min={4} max={60} format={(v) => `${Math.round(v)}px`} onChange={setBrush} resetTo={20} />
            </>
          )}
        </>
      );
    }
    if (activeTool === 'text') {
      const sel = items.find((it) => it.id === selectedId) ?? null;
      return (
        <>
          <View style={styles.rowButtons}>
            <View style={styles.grow}>
              <Button title="Add text" icon="add" variant="secondary" onPress={addText} fullWidth />
            </View>
            <View style={styles.grow}>
              <Button title="Add logo" icon="image-outline" variant="secondary" onPress={addLogo} fullWidth />
            </View>
          </View>

          {!sel ? (
            <Text style={styles.hint}>Tap a text or logo on the image to edit it, or add one above.</Text>
          ) : sel.kind === 'text' ? (
            <>
              <Text style={styles.hint}>Tap the text on the image to edit the words.</Text>
              <Segmented options={FONT_OPTIONS} value={sel.font} onChange={(f) => updateItem(sel.id, { font: f })} scroll />
              <ColorSwatchRow value={sel.color} presets={TEXT_COLORS} onChange={(c) => updateItem(sel.id, { color: c })} />
              <LabeledSlider label="Size" value={sel.sizePct} min={3} max={30} format={(v) => `${Math.round(v)}%`} onChange={(v) => updateItem(sel.id, { sizePct: v })} resetTo={8} />
              <LabeledSlider label="Opacity" value={sel.opacity} min={5} max={100} format={(v) => `${Math.round(v)}%`} onChange={(v) => updateItem(sel.id, { opacity: v })} resetTo={100} />
              <Button title="Delete text" icon="trash-outline" variant="ghost" onPress={() => deleteItem(sel.id)} fullWidth />
            </>
          ) : (
            <>
              <Text style={styles.hint}>Drag the logo on the image to position it.</Text>
              <LabeledSlider label="Size" value={sel.sizePct} min={5} max={60} format={(v) => `${Math.round(v)}%`} onChange={(v) => updateItem(sel.id, { sizePct: v })} resetTo={24} />
              <LabeledSlider label="Opacity" value={sel.opacity} min={5} max={100} format={(v) => `${Math.round(v)}%`} onChange={(v) => updateItem(sel.id, { opacity: v })} resetTo={100} />
              <Button title="Delete logo" icon="trash-outline" variant="ghost" onPress={() => deleteItem(sel.id)} fullWidth />
            </>
          )}
        </>
      );
    }
    if (activeTool === 'sticker') {
      const sel = items.find((it) => it.id === selectedId) ?? null;
      return (
        <>
          <StickerPicker onPick={addSticker} side={wide} />
          <View style={styles.inlineRow}>
            <Text style={[styles.hint, styles.grow]}>
              {sel ? 'Drag to move it. Drag the dot to resize and turn it.' : items.length ? 'Tap a sticker on the photo to change it.' : 'Pick one to put it on the photo.'}
            </Text>
            {/* For a sticker that is hard to tap: small, under another one, or without a touch screen. */}
            {items.length > (sel ? 1 : 0) && (
              <IconButton
                icon="arrow-forward"
                label="Select next sticker"
                onPress={() => setSelectedId(items[(items.findIndex((it) => it.id === selectedId) + 1) % items.length].id)}
              />
            )}
            {sel && <IconButton icon="trash-outline" label="Delete sticker" onPress={() => deleteItem(sel.id)} />}
          </View>
          {sel && (
            <>
              {/* Next to each other: below each other the last one is cut off on a small phone. */}
              <View style={styles.sliderRow}>
                <View style={styles.grow}>
                  <LabeledSlider label="Size" value={sel.sizePct} min={STICKER_SIZE.min} max={STICKER_SIZE.max} format={(v) => `${Math.round(v)}%`} onChange={(v) => updateItem(sel.id, { sizePct: v })} resetTo={STICKER_SIZE.start} />
                </View>
                <View style={styles.grow}>
                  <LabeledSlider label="Turn" value={sel.angle} min={-180} max={180} format={(v) => `${Math.round(v)}°`} onChange={(v) => updateItem(sel.id, { angle: v })} resetTo={0} />
                </View>
              </View>
            </>
          )}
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

function TransformButton({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.tBtn, pressed && styles.pressed, disabled && styles.tBtnDisabled]}>
      <Ionicons name={icon} size={20} color={colors.text} />
      <Text style={styles.tLabel}>{label}</Text>
    </Pressable>
  );
}

function sameSnap(a: { [k: string]: unknown }, b: { [k: string]: unknown }): boolean {
  for (const k of Object.keys(a)) if (a[k] !== b[k]) return false;
  return true;
}

function IconButton({ icon, label, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }, disabled && { opacity: 0.4 }]}>
      <Ionicons name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sliderRow: { flexDirection: 'row', gap: spacing.lg },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBtn: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  adjRow: { flexDirection: 'row', gap: spacing.sm },
  adjBtn: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.sm, paddingHorizontal: 4, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  adjBtnOn: { backgroundColor: colors.primary },
  adjLabel: { color: colors.textDim, fontSize: font.tiny, fontWeight: '700' },
  adjLabelOn: { color: '#26150A' },
  stageHint: { position: 'absolute', top: spacing.sm, alignSelf: 'center', backgroundColor: 'rgba(42,38,32,0.8)', borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
  stageHintText: { color: '#FCF8EF', fontSize: font.small, fontWeight: '600' },
  root: { flex: 1, backgroundColor: colors.bg },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  info: { color: colors.textDim, fontSize: font.small, fontWeight: '600' },
  privacy: { color: colors.textDim, fontSize: font.tiny, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  change: { color: colors.accent, fontSize: font.small, fontWeight: '700' },
  body: { flex: 1 },
  bodyWide: { flexDirection: 'row' },
  panel: { borderLeftWidth: 1, borderLeftColor: colors.border, backgroundColor: colors.bg },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  loadingFull: { alignItems: 'center', justifyContent: 'center' },
  savingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(11,14,20,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  savingText: { color: colors.text, fontSize: font.body, fontWeight: '600' },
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
  canvasInput: {
    position: 'absolute',
    textAlign: 'center',
    fontWeight: '800',
    padding: 0,
    includeFontPadding: false,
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
