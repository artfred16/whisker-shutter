import type { NavigationContainerRef } from '@react-navigation/native';
import { useEffect, useRef, type RefObject } from 'react';
import { BackHandler } from 'react-native';

import type { RootStackParamList } from '../navigation/types';

export type NavigationRef = RefObject<NavigationContainerRef<RootStackParamList> | null>;

/** While `active`, the back button calls `onBack` instead of leaving the screen. */
export function useBackHandler(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current();
      return true;
    });
    return () => sub.remove();
  }, [active]);
}

/** Phones already send back presses to the navigator. Returns what to call when it changes. */
export function useBrowserBack(_navigation: NavigationRef): (() => void) | undefined {
  return undefined;
}
