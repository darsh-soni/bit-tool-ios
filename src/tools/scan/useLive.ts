/** Subscribe a component to a Dexie query; re-renders whenever the tables it reads change. */
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'preact/hooks';

export function useLive<T>(query: () => Promise<T>, deps: unknown[], initial: T): T {
  const [value, setValue] = useState<{ v: T }>({ v: initial });
  useEffect(() => {
    const sub = liveQuery(query).subscribe({
      next: (v) => setValue({ v }),
      error: () => setValue({ v: initial }),
    });
    return () => sub.unsubscribe();
  }, deps);
  return value.v;
}
