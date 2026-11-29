import {useCallback, useRef, useState} from 'react';

const MAX_STEPS = 100;
// Changes with the same merge key closer together than this count as one step (e.g. typing).
const MERGE_WINDOW_MS = 1000;

type History<T> = {past: T[]; present: T; future: T[]};

export function useHistory<T>(initial: T) {
  const [history, setHistory] = useState<History<T>>({past: [], present: initial, future: []});
  const lastChange = useRef<{key: string; at: number} | null>(null);

  const set = useCallback((next: T, mergeKey?: string) => {
    const now = Date.now();
    const previous = lastChange.current;
    const isSameStep = mergeKey !== undefined && previous?.key === mergeKey && now - previous.at < MERGE_WINDOW_MS;
    lastChange.current = mergeKey === undefined ? null : {key: mergeKey, at: now};
    setHistory((current) =>
      next === current.present
        ? current
        : {
            past: isSameStep ? current.past : [...current.past, current.present].slice(-MAX_STEPS),
            present: next,
            future: [],
          },
    );
  }, []);

  const undo = useCallback(() => {
    lastChange.current = null;
    setHistory((current) => {
      const previous = current.past.at(-1);
      if (previous === undefined) return current;
      return {past: current.past.slice(0, -1), present: previous, future: [current.present, ...current.future]};
    });
  }, []);

  const redo = useCallback(() => {
    lastChange.current = null;
    setHistory((current) => {
      const [next, ...rest] = current.future;
      if (next === undefined) return current;
      return {past: [...current.past, current.present], present: next, future: rest};
    });
  }, []);

  // Starts over without history, e.g. when another video is loaded.
  const reset = useCallback((value: T) => {
    lastChange.current = null;
    setHistory({past: [], present: value, future: []});
  }, []);

  return {
    value: history.present,
    set,
    undo,
    redo,
    reset,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
