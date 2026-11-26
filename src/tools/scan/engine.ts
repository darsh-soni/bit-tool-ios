/**
 * Barcode engine: the barcode-detector ponyfill backed by zxing-wasm. The .wasm is bundled
 * (no CDN), fetched on first use and cached by the service worker ("bitpocket-packs").
 */
import { BarcodeDetector, prepareZXingModule, type BarcodeFormat } from 'barcode-detector/ponyfill';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export const FORMATS: BarcodeFormat[] = ['qr_code', 'code_128', 'code_39', 'ean_13', 'data_matrix'];

export const FORMAT_LABELS: Record<string, string> = {
  qr_code: 'QR code',
  code_128: 'Code 128',
  code_39: 'Code 39',
  ean_13: 'EAN-13',
  data_matrix: 'Data Matrix',
};

let ready: Promise<BarcodeDetector> | undefined;

export function getDetector(): Promise<BarcodeDetector> {
  ready ??= (async () => {
    await prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) =>
          path.endsWith('.wasm') ? new URL(wasmUrl, location.href).href : prefix + path,
      },
      fireImmediately: true,
    });
    return new BarcodeDetector({ formats: FORMATS });
  })();
  ready.catch(() => (ready = undefined));
  return ready;
}

export interface Read {
  text: string;
  format: string;
  at: number;
}
