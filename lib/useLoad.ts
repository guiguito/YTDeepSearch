import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from './backend';

/** Sent to the window when an AI assistant changed the library. */
export const OUTSIDE = 'outside-change';
/** Sent to the window, with the video's id, when its transcript changed in the background. */
export const TRANSCRIPT = 'transcript-change';

/** Runs `load` now and whenever `deps` change. Only the latest answer is kept. `live`: also when an assistant changed something. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[], live = false) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo -- the caller lists what `load` depends on
  const run = useCallback(load, deps);
  const reload = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const d = await run();
      if (mine !== turn.current) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (mine === turn.current) setError(errorMessage(e));
    }
  }, [run]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads local data; the state is set once it arrives
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter, not a DOM node: the live value is the point
    return () => { turn.current++; };
  }, [reload]);
  useEffect(() => {
    if (!live) return;
    const again = () => void reload();
    window.addEventListener(OUTSIDE, again);
    return () => window.removeEventListener(OUTSIDE, again);
  }, [live, reload]);
  return { data, error, reload };
}
