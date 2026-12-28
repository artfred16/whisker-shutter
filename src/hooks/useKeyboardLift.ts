import { useEffect, useRef, useState, type RefObject } from 'react';
import { Keyboard, Platform, type TextInput } from 'react-native';

const GAP = 16;

/**
 * How far to move the photo up so the text being typed on it is not under the keyboard.
 * Mostly for an iPad held sideways, where the keyboard covers half the photo.
 * Only for iPhones and iPads: Android and browsers make room for the keyboard on their own.
 */
export function useKeyboardLift(input: RefObject<TextInput | null>, editingId: string | null): number {
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  const [lift, setLift] = useState(0);
  const liftRef = useRef(lift);
  liftRef.current = lift;

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const show = Keyboard.addListener('keyboardWillShow', (e) => setKeyboardTop(e.endCoordinates.screenY));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeyboardTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    // A floating iPad keyboard can report 0. It can be moved out of the way.
    if (editingId === null || !keyboardTop) {
      setLift(0);
      return;
    }
    // The measured place already includes the current lift.
    input.current?.measureInWindow((_x, y, _w, h) => {
      setLift(Math.max(0, Math.round(liftRef.current + y + h + GAP - keyboardTop)));
    });
  }, [input, editingId, keyboardTop]);

  return lift;
}
