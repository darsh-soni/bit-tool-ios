/** Run async work (usually a live lookup) with abort-on-rerun and loading/error state. */
import { useEffect, useRef, useState } from 'preact/hooks';

export type AsyncState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; data: T }
  | { status: 'error'; error: Error };

export function useAsync<T>() {
  const [state, setState] = useState<AsyncState<T>>({ status: 'idle' });
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const run = async (fn: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState({ status: 'loading' });
    try {
      const data = await fn(c.signal);
      if (!c.signal.aborted) setState({ status: 'done', data });
      return data;
    } catch (e) {
      if (c.signal.aborted) return undefined;
      setState({ status: 'error', error: e instanceof Error ? e : new Error(String(e)) });
      return undefined;
    }
  };
  const reset = () => {
    ctrl.current?.abort();
    setState({ status: 'idle' });
  };
  return { state, run, reset };
}
