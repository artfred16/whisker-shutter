import { Platform } from 'react-native';

/** True on computers with a mouse or trackpad. */
export const HAS_MOUSE = Platform.OS === 'web' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
