/**
 * Offline packs: heavy assets downloaded on first use and kept in Cache Storage
 * ("bitpocket-packs", the same cache the service worker serves them from, CacheFirst).
 */
import zxingWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import zxingWriterUrl from 'zxing-wasm/writer/zxing_writer.wasm?url';

export const PACK_CACHE = 'bitpocket-packs';

export interface Pack {
  id: string;
  name: string;
  detail: string;
  url?: string;
  /** Phase the pack ships in, when not yet available. */
  phase?: number;
  /** Approximate download size, for "Download (~N MB)" prompts. */
  approxBytes?: number;
}

/** MAC vendor list built by scripts/build-oui-pack.mjs (npm run packs:oui). */
export const OUI_PACK: Pack = {
  id: 'oui',
  name: 'MAC vendor list',
  detail: 'IEEE OUI registry (MA-L, MA-M, MA-S)',
  url: `${import.meta.env.BASE_URL}packs/oui.pack.gz`,
  approxBytes: 600_000,
};

export const PACKS: Pack[] = [
  {
    id: 'scanner',
    name: 'Scanner engine',
    detail: 'zxing-wasm barcode decoder',
    url: zxingWasmUrl,
  },
  {
    id: 'qr-writer',
    name: 'QR code maker',
    detail: 'zxing-wasm writer for Wi-Fi QR signs',
    url: zxingWriterUrl,
  },
  OUI_PACK,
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

const hasCaches = () => typeof caches !== 'undefined';

export async function isPackCached(p: Pack): Promise<boolean> {
  if (!p.url || !hasCaches()) return false;
  return !!(await (await caches.open(PACK_CACHE)).match(abs(p.url)));
}

/** Thrown when a pack isn't saved yet and there's no connection to fetch it. */
export class PackOfflineError extends Error {
  constructor(public readonly pack: Pack) {
    super(`${pack.name} isn't downloaded yet, and you're offline.`);
    this.name = 'PackOfflineError';
  }
}

/** Gunzip if the bytes start with the gzip magic number; otherwise decode as UTF-8 text. */
export async function gunzipText(bytes: Uint8Array): Promise<string> {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined')
      throw new Error("This browser can't unpack the list (needs iOS 16.4 or later).");
    const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).text();
  }
  return new TextDecoder().decode(bytes);
}

/**
 * A text pack, from Cache Storage when saved, otherwise downloaded once and saved.
 * Servers that already decoded the gzip (Content-Encoding) are handled too.
 */
export async function loadPackText(p: Pack): Promise<string> {
  if (!p.url) throw new Error(`${p.name} isn't available yet.`);
  const url = abs(p.url);
  const cache = hasCaches() ? await caches.open(PACK_CACHE) : null;
  let res = await cache?.match(url);
  if (!res) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false)
      throw new PackOfflineError(p);
    const net = await fetch(url);
    if (!net.ok) throw new Error(`Download failed (HTTP ${net.status}).`);
    if (cache) await cache.put(url, net.clone());
    res = net;
  }
  return gunzipText(new Uint8Array(await res.arrayBuffer()));
}
