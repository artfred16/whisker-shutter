/** One shape of a sticker: an SVG path in a 100 by 100 box, filled, or drawn as a line when it has a width. */
type Shape = { d: string; color: string; line?: number };

/** `edge` is the outline that gets the white border, like a paper sticker. Later shapes lie on top. */
export type StickerArt = { id: string; label: string; edge: string; shapes: Shape[] };

const INK = '#2A2620';
const ORANGE = '#F2A23E';
const DARK_ORANGE = '#D97F1E';
const PINK = '#F59AA5';
const RED = '#EF4F5F';
const CREAM = '#FFF3DC';

const circle = (x: number, y: number, r: number, ry = r) => `M${x - r} ${y}a${r} ${ry} 0 1 0 ${2 * r} 0a${r} ${ry} 0 1 0 ${-2 * r} 0Z`;
const heart = (x: number, y: number, s: number) =>
  `M${x} ${y + 0.9 * s}C${x - 0.5 * s} ${y + 0.5 * s} ${x - s} ${y + 0.15 * s} ${x - s} ${y - 0.3 * s}C${x - s} ${y - 0.85 * s} ${x - 0.3 * s} ${y - 0.95 * s} ${x} ${y - 0.4 * s}C${x + 0.3 * s} ${y - 0.95 * s} ${x + s} ${y - 0.85 * s} ${x + s} ${y - 0.3 * s}C${x + s} ${y + 0.15 * s} ${x + 0.5 * s} ${y + 0.5 * s} ${x} ${y + 0.9 * s}Z`;

const HEAD = 'M14 14C13 9 18 7 22 10L38 21C46 19 54 19 62 21L78 10C82 7 87 9 86 14L84 38C88 45 90 52 89 59C87 78 71 90 50 90C29 90 13 78 11 59C10 52 12 45 16 38Z';
const INNER_EARS = 'M20 18L22 34L33 25ZM80 18L78 34L67 25Z';
const NOSE = 'M44 60Q50 57 56 60Q55 66 50 67Q45 66 44 60Z';
const MOUTH = 'M50 67V70Q46 77 39 73M50 70Q54 77 61 73';
const FACE_WHISKERS = 'M4 55L22 59M4 69L22 67M96 55L78 59M96 69L78 67';
const FOREHEAD = 'M50 21V34M41 22L43 32M59 22L57 32';

const cat = (id: string, label: string, fur: string, marks: string, face: Shape[]): StickerArt => ({
  id,
  label,
  edge: HEAD,
  shapes: [
    { d: HEAD, color: fur },
    { d: INNER_EARS, color: PINK },
    { d: FOREHEAD, color: marks, line: 4 },
    ...face,
    { d: NOSE, color: PINK },
  ],
});

/** Drawn for this app. */
export const STICKERS: StickerArt[] = [
  cat('cat-happy', 'Happy cat', ORANGE, DARK_ORANGE, [
    { d: circle(50, 72, 19, 13), color: CREAM },
    { d: circle(32, 51, 6.5, 8), color: INK },
    { d: circle(68, 51, 6.5, 8), color: INK },
    { d: `${circle(34.5, 48, 2.3)}${circle(70.5, 48, 2.3)}`, color: '#FFFFFF' },
    { d: MOUTH, color: INK, line: 2.8 },
    { d: FACE_WHISKERS, color: INK, line: 2 },
  ]),
  cat('cat-love', 'Cat in love', '#F7DDB5', '#DDB377', [
    { d: circle(50, 72, 19, 13), color: '#FFFFFF' },
    { d: `${heart(31, 50, 11)}${heart(69, 50, 11)}`, color: RED },
    { d: 'M38 70Q50 88 62 70Q50 74 38 70Z', color: INK },
    { d: FACE_WHISKERS, color: INK, line: 2 },
  ]),
  cat('cat-sleepy', 'Sleepy cat', '#4A5568', '#343D4D', [
    { d: 'M24 51Q32 59 40 51M60 51Q68 59 76 51', color: CREAM, line: 3.6 },
    { d: MOUTH, color: CREAM, line: 2.8 },
    { d: FACE_WHISKERS, color: '#C9D1DE', line: 2 },
  ]),
  {
    id: 'paw',
    label: 'Paw',
    edge: `M50 44C64 44 80 60 80 74C80 86 68 88 60 85C53 82 47 82 40 85C32 88 20 86 20 74C20 60 36 44 50 44Z${circle(17, 44, 9.5, 12)}${circle(37, 24, 10, 13)}${circle(63, 24, 10, 13)}${circle(83, 44, 9.5, 12)}`,
    shapes: [
      { d: `M50 44C64 44 80 60 80 74C80 86 68 88 60 85C53 82 47 82 40 85C32 88 20 86 20 74C20 60 36 44 50 44Z${circle(17, 44, 9.5, 12)}${circle(37, 24, 10, 13)}${circle(63, 24, 10, 13)}${circle(83, 44, 9.5, 12)}`, color: ORANGE },
      { d: 'M50 53C58 53 68 63 68 71C68 77 61 77 57 75C52 73 48 73 43 75C39 77 32 77 32 71C32 63 42 53 50 53Z', color: '#FFD08A' },
    ],
  },
  {
    id: 'fish',
    label: 'Fish',
    edge: 'M8 50C18 28 46 20 68 44L88 28C93 25 95 29 93 34C89 45 89 55 93 66C95 71 93 75 88 72L68 56C46 80 18 72 8 50Z',
    shapes: [
      { d: 'M8 50C18 28 46 20 68 44L88 28C93 25 95 29 93 34C89 45 89 55 93 66C95 71 93 75 88 72L68 56C46 80 18 72 8 50Z', color: '#4FA8D8' },
      { d: 'M14 57C24 71 46 75 63 58C48 64 28 65 14 57Z', color: '#BFE4F5' },
      { d: 'M36 34Q44 50 36 66M49 40Q54 50 49 60M80 42V58', color: '#2F7FAE', line: 3 },
      { d: circle(23, 45, 4.5), color: INK },
      { d: circle(24.5, 43.5, 1.6), color: '#FFFFFF' },
    ],
  },
  {
    id: 'yarn',
    label: 'Ball of yarn',
    edge: `${circle(46, 48, 37)}M40 78Q62 96 92 84L94 91Q60 104 34 80Z`,
    shapes: [
      { d: 'M46 84Q66 95 92 87', color: '#D8455A', line: 5 },
      { d: circle(46, 48, 37), color: '#F0687A' },
      { d: 'M12 38Q38 18 74 26M10 52Q40 28 82 42M16 68Q46 42 83 56M30 81Q54 58 78 66M52 12Q30 44 40 84M66 18Q52 48 60 82', color: '#C93B51', line: 3 },
    ],
  },
  {
    id: 'ears',
    label: 'Cat ears',
    edge: 'M6 78L14 24C15 18 20 18 24 22L44 46L36 58ZM94 78L86 24C85 18 80 18 76 22L56 46L64 58Z',
    shapes: [
      { d: 'M6 78L14 24C15 18 20 18 24 22L44 46L36 58ZM94 78L86 24C85 18 80 18 76 22L56 46L64 58Z', color: ORANGE },
      { d: 'M15 62L20 34L34 50L30 55ZM85 62L80 34L66 50L70 55Z', color: PINK },
    ],
  },
  {
    id: 'whiskers',
    label: 'Nose and whiskers',
    edge: 'M38 40Q50 33 62 40Q61 53 50 57Q39 53 38 40Z',
    shapes: [
      { d: 'M4 34L30 44M2 53H29M6 72L31 60M96 34L70 44M98 53H71M94 72L69 60M50 56V63Q44 74 34 68M50 63Q56 74 66 68', color: '#FFFFFF', line: 8 },
      { d: 'M4 34L30 44M2 53H29M6 72L31 60M96 34L70 44M98 53H71M94 72L69 60M50 56V63Q44 74 34 68M50 63Q56 74 66 68', color: INK, line: 3.4 },
      { d: 'M38 40Q50 33 62 40Q61 53 50 57Q39 53 38 40Z', color: PINK },
      { d: 'M44 42Q48 39 52 40', color: '#FFFFFF', line: 2.4 },
    ],
  },
];

/** How far the white border reaches past the outline. */
export const EDGE = 4;

/** Drawn with the phone's or computer's own emoji, so they look different on each. All are from 2018 or older. */
export const EMOJI: [emoji: string, label: string][] = [
  ['😀', 'Grinning face'], ['😂', 'Tears of joy'], ['😊', 'Smiling face'], ['😍', 'Heart eyes'], ['😘', 'Blowing a kiss'],
  ['😎', 'Sunglasses'], ['🤩', 'Star eyes'], ['🥳', 'Party face'], ['😜', 'Winking with tongue'], ['🤔', 'Thinking face'],
  ['😴', 'Sleeping face'], ['😭', 'Crying face'], ['😡', 'Angry face'], ['😱', 'Screaming face'], ['🙈', 'See-no-evil monkey'],
  ['😺', 'Grinning cat'], ['😻', 'Cat with heart eyes'], ['😹', 'Cat with tears of joy'], ['🐱', 'Cat face'], ['🐾', 'Paw prints'],
  ['🐶', 'Dog face'], ['🦊', 'Fox'], ['🐻', 'Bear'], ['🦄', 'Unicorn'], ['🦋', 'Butterfly'],
  ['👍', 'Thumbs up'], ['👏', 'Clapping hands'], ['🙌', 'Raised hands'], ['👋', 'Waving hand'], ['💪', 'Strong arm'],
  ['❤️', 'Red heart'], ['💕', 'Two hearts'], ['💔', 'Broken heart'], ['⭐', 'Star'], ['✨', 'Sparkles'],
  ['🔥', 'Fire'], ['💯', 'Hundred points'], ['🎉', 'Party popper'], ['🎂', 'Birthday cake'], ['🎈', 'Balloon'],
  ['🎁', 'Gift'], ['👑', 'Crown'], ['🌸', 'Blossom'], ['🌈', 'Rainbow'], ['☀️', 'Sun'],
  ['🌙', 'Moon'], ['🎄', 'Christmas tree'], ['🍕', 'Pizza'], ['☕', 'Coffee'], ['✅', 'Check mark'],
];
