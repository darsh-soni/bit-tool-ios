/** Tool inputs live in the hash query so deep links and iOS Shortcuts can prefill them. */
import { route, setParams } from './router';

/** Read a query param reactively; the setter merges into the current params (no history entry). */
export function useParam(key: string, fallback = ''): [string, (v: string) => void] {
  const value = route.value.params[key] ?? fallback;
  const set = (v: string) => {
    const next: Record<string, string | undefined> = { ...route.value.params, [key]: v };
    if (v === '' || v === fallback) next[key] = undefined;
    setParams(next);
  };
  return [value, set];
}

/** Set several params at once. */
export function updateParams(p: Record<string, string | undefined>) {
  setParams({ ...route.value.params, ...p });
}
