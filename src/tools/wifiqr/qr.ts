/** QR rendering with the self-hosted zxing-wasm writer (loaded on first use, no CDN). */
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer';
import wasmUrl from 'zxing-wasm/writer/zxing_writer.wasm?url';

let ready: Promise<unknown> | undefined;

/** Render text as a QR code and return an object URL for an SVG image (caller revokes it). */
export async function qrObjectUrl(text: string): Promise<string> {
  ready ??= prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith('.wasm') ? new URL(wasmUrl, location.href).href : prefix + path,
    },
    fireImmediately: true,
  });
  try {
    await ready;
  } catch (e) {
    ready = undefined;
    throw e;
  }
  const r = await writeBarcode(text, { format: 'QRCode', options: 'ecLevel=M', scale: 8 });
  if (r.error || !r.svg) throw new Error(r.error || 'The QR writer returned nothing.');
  return URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' }));
}
