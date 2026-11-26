/**
 * Barcode engine: the barcode-detector ponyfill backed by zxing-wasm. The .wasm is bundled
 * (no CDN), fetched on first use and cached by the service worker ("bitpocket-packs").
 */
import { BarcodeDetector, prepareZXingModule, type BarcodeFormat } from 'barcode-detector/ponyfill';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export type { BarcodeFormat };

export const FORMATS: BarcodeFormat[] = ['qr_code', 'code_128', 'code_39', 'ean_13', 'data_matrix'];

export const FORMAT_LABELS: Record<string, string> = {
  qr_code: 'QR code',
  code_128: 'Code 128',
  code_39: 'Code 39',
  ean_13: 'EAN-13',
  data_matrix: 'Data Matrix',
};

export const formatLabel = (f: string): string => FORMAT_LABELS[f] ?? f;

let module: Promise<unknown> | undefined;
const detectors = new Map<string, BarcodeDetector>();

/** Load the WASM once, then hand out a detector per format set. */
export async function getDetector(formats: BarcodeFormat[] = FORMATS): Promise<BarcodeDetector> {
  module ??= prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith('.wasm') ? new URL(wasmUrl, location.href).href : prefix + path,
    },
    fireImmediately: true,
  });
  try {
    await module;
  } catch (e) {
    module = undefined;
    throw e;
  }
  const key = [...formats].sort().join(',');
  let d = detectors.get(key);
  if (!d) {
    d = new BarcodeDetector({ formats });
    detectors.set(key, d);
  }
  return d;
}

/** Plain-language camera/engine error with the nearest workaround. */
export function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Camera access was denied. Allow it in iOS Settings › Apps › Safari › Camera (or tap Allow when asked), then try again. You can also scan a photo instead.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'No usable camera was found. Try Scan photo instead.';
  if (name === 'NotReadableError')
    return 'The camera is busy in another app. Close it and try again.';
  if (typeof window !== 'undefined' && !window.isSecureContext) return 'The camera needs HTTPS.';
  const msg = e instanceof Error ? e.message : String(e);
  if (/wasm|fetch|compile/i.test(msg))
    return `The scanner engine couldn't load (${msg}). Open the scanner once while online.`;
  return `Couldn't start the camera: ${msg}`;
}

/** Decode every barcode in a still image (the "Scan photo" fallback). */
export async function decodeImage(
  file: Blob,
  formats: BarcodeFormat[] = FORMATS,
): Promise<{ text: string; format: string }[]> {
  const detector = await getDetector(formats);
  const bmp = await createImageBitmap(file);
  try {
    return (await detector.detect(bmp)).map((c) => ({ text: c.rawValue, format: c.format }));
  } finally {
    bmp.close();
  }
}
