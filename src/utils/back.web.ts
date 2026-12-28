import { useEffect, useRef } from 'react';

import type { NavigationRef } from './back';

/**
 * The browser's Back button. The page never changes its address, so the history gets one
 * entry for every step that Back can undo: each screen above the first, and each open tool
 * or pop-up. `position` is where the browser is in those entries.
 */
let navigation: NavigationRef | null = null;
const handlers: { current: () => void }[] = [];
let position = 0;
let ownMove = false; // a history.go() of ours hasn't arrived yet
let queued = false;

const depth = () => (navigation?.current?.getRootState()?.index ?? 0) + handlers.length;

function sync() {
  if (ownMove) return; // popstate calls this again
  const target = depth();
  while (position < target) {
    position += 1;
    history.pushState({ whiskerDepth: position }, '');
  }
  if (position > target) {
    ownMove = true;
    history.go(target - position);
  }
}

/** Closing a tool and opening the next happen together; look only at the end result. */
function queueSync() {
  if (queued) return;
  queued = true;
  setTimeout(() => {
    queued = false;
    sync();
  }, 0);
}

function onPopState(e: PopStateEvent) {
  position = (e.state as { whiskerDepth?: number } | null)?.whiskerDepth ?? 0;
  if (ownMove) {
    ownMove = false;
  } else if (position < depth()) {
    const handler = handlers[handlers.length - 1];
    if (handler) handler.current();
    else navigation?.current?.goBack();
  }
  // Studio can refuse to close (unsaved edits): then the step is put back.
  setTimeout(sync, 50);
}

/** While `active`, the back button calls `onBack` instead of leaving the screen. */
export function useBackHandler(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    handlers.push(latest);
    queueSync();
    return () => {
      handlers.splice(handlers.indexOf(latest), 1);
      queueSync();
    };
  }, [active]);
}

/** Returns what to call when the navigator changes. */
export function useBrowserBack(ref: NavigationRef): () => void {
  useEffect(() => {
    navigation = ref;
    // After a reload the app is on its first screen again, whatever the old entry said.
    position = 0;
    history.replaceState({ whiskerDepth: 0 }, '');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [ref]);
  return queueSync;
}
