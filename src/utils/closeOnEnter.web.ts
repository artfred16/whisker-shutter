import type { TextInputProps } from 'react-native';

const android = /Android/.test(navigator.userAgent);
// iPads call themselves Macs, but Macs have no touch screen.
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/**
 * Makes the "done" key of a phone or tablet keyboard close the keyboard, in the two cases where
 * react-native-web ignores Enter:
 * - Android keyboards keep the last word open for changes ("composing").
 * - iPhones and iPads switch Shift on by themselves, which makes it Shift+Enter.
 * While an iPhone is composing (Japanese, Chinese), Enter picks a word, so it is left alone.
 * Computers are left alone for the same reason.
 */
export const closeOnEnter: TextInputProps['onKeyPress'] =
  android || apple
    ? (e) => {
        const key = e.nativeEvent as unknown as KeyboardEvent;
        const composing = key.isComposing || key.keyCode === 229;
        if (key.key === 'Enter' && (android || !composing)) (e.target as unknown as HTMLElement).blur();
      }
    : undefined;
