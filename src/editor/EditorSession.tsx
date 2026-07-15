import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react';

export type EditableImage = { uri: string; width: number; height: number };

type State = {
  original: EditableImage | null;
  image: EditableImage | null;
  past: EditableImage[];
  future: EditableImage[];
};

type Action =
  | { type: 'begin'; image: EditableImage }
  | { type: 'load'; original: EditableImage; image: EditableImage }
  | { type: 'apply'; image: EditableImage; fromUri?: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset' }
  | { type: 'end' };

const EMPTY: State = { original: null, image: null, past: [], future: [] };

// A pure reducer keeps every commit atomic: `apply` reads the *current* working
// image from state, so two rapid commits can never push a stale value.
function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'begin':
      return { original: action.image, image: action.image, past: [], future: [] };
    case 'load':
      // Resume a saved project: distinct original + current, fresh history.
      return { original: action.original, image: action.image, past: [], future: [] };
    case 'apply': {
      // Ignore a late commit whose starting image is no longer current
      // (user undid, started a new session, or applied something else meanwhile).
      if (action.fromUri && state.image?.uri !== action.fromUri) return state;
      if (!state.image) return state;
      return {
        ...state,
        past: [...state.past, state.image],
        image: action.image,
        future: [],
      };
    }
    case 'undo': {
      if (state.past.length === 0 || !state.image) return state;
      const prev = state.past[state.past.length - 1];
      return {
        ...state,
        past: state.past.slice(0, -1),
        image: prev,
        future: [state.image, ...state.future],
      };
    }
    case 'redo': {
      if (state.future.length === 0 || !state.image) return state;
      const next = state.future[0];
      return {
        ...state,
        past: [...state.past, state.image],
        image: next,
        future: state.future.slice(1),
      };
    }
    case 'reset':
      return { ...state, image: state.original, past: [], future: [] };
    case 'end':
      return EMPTY;
    default:
      return state;
  }
}

type EditorSessionValue = {
  active: boolean;
  original: EditableImage | null;
  image: EditableImage | null;
  steps: number;
  canUndo: boolean;
  canRedo: boolean;
  begin: (image: EditableImage) => void;
  /** Resume a saved project with a distinct original + current working image. */
  load: (original: EditableImage, image: EditableImage) => void;
  /** Commit an edit. Pass `fromUri` (the image it started from) to drop stale commits. */
  apply: (image: EditableImage, fromUri?: string) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
  end: () => void;
};

const EditorSessionContext = createContext<EditorSessionValue | null>(null);

export function EditorSessionProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, EMPTY);

  const begin = useCallback((image: EditableImage) => dispatch({ type: 'begin', image }), []);
  const load = useCallback(
    (original: EditableImage, image: EditableImage) => dispatch({ type: 'load', original, image }),
    [],
  );
  const apply = useCallback(
    (image: EditableImage, fromUri?: string) => dispatch({ type: 'apply', image, fromUri }),
    [],
  );
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const reset = useCallback(() => dispatch({ type: 'reset' }), []);
  const end = useCallback(() => dispatch({ type: 'end' }), []);

  const value = useMemo<EditorSessionValue>(
    () => ({
      active: state.image != null,
      original: state.original,
      image: state.image,
      steps: state.past.length,
      canUndo: state.past.length > 0,
      canRedo: state.future.length > 0,
      begin,
      load,
      apply,
      undo,
      redo,
      reset,
      end,
    }),
    [state, begin, load, apply, undo, redo, reset, end],
  );

  return <EditorSessionContext.Provider value={value}>{children}</EditorSessionContext.Provider>;
}

export function useEditorSession(): EditorSessionValue {
  const ctx = useContext(EditorSessionContext);
  if (!ctx) {
    throw new Error('useEditorSession must be used within an EditorSessionProvider');
  }
  return ctx;
}
