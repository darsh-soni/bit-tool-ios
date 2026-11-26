import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';

const cache = new Map<unknown, ComponentType>();

/** Load a lazy chunk's default export; null while loading, Error on failure. */
export function useLazy(loader: (() => Promise<{ default: ComponentType }>) | undefined) {
  const [state, setState] = useState<ComponentType | Error | null>(
    () => (loader && cache.get(loader)) || null,
  );
  useEffect(() => {
    if (!loader) return;
    const hit = cache.get(loader);
    if (hit) {
      setState(() => hit);
      return;
    }
    let live = true;
    setState(null);
    loader().then(
      (m) => {
        cache.set(loader, m.default);
        if (live) setState(() => m.default);
      },
      (e: unknown) => live && setState(e instanceof Error ? e : new Error(String(e))),
    );
    return () => {
      live = false;
    };
  }, [loader]);
  return state;
}
