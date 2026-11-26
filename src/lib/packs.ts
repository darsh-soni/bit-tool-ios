/**
 * Offline packs: heavy assets downloaded on first use and kept in Cache Storage
 * ("bitpocket-packs", the same cache the service worker serves them from, CacheFirst).
 */
import zxingWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export const PACK_CACHE = 'bitpocket-packs';

export interface Pack {
  id: string;
  name: string;
  detail: string;
  url?: string;
  /** Phase the pack ships in, when not yet available. */
  phase?: number;
}

export const PACKS: Pack[] = [
  {
    id: 'scanner',
    name: 'Scanner engine',
    detail: 'zxing-wasm barcode decoder',
    url: zxingWasmUrl,
  },
  { id: 'oui', name: 'MAC vendor list', detail: 'IEEE OUI registry', phase: 1 },
];

const abs = (u: string) => new URL(u, location.href).href;

export async function packSize(p: Pack): Promise<number | null> {
  if (!p.url || !('caches' in window)) return null;
  const res = await (await caches.open(PACK_CACHE)).match(abs(p.url));
  if (!res) return null;
  return (await res.blob()).size;
}

export async function downloadPack(p: Pack): Promise<number> {
  if (!p.url) throw new Error(`${p.name} isn't available yet.`);
  if (!('caches' in window)) throw new Error('This browser has no Cache Storage.');
  const res = await fetch(abs(p.url), { cache: 'no-store' });
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status}).`);
  const cache = await caches.open(PACK_CACHE);
  await cache.put(abs(p.url), res.clone());
  return (await res.blob()).size;
}

export async function clearPack(p: Pack): Promise<void> {
  if (!p.url || !('caches' in window)) return;
  await (await caches.open(PACK_CACHE)).delete(abs(p.url));
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}
