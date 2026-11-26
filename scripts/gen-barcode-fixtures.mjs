#!/usr/bin/env node
// Writes PNG barcode fixtures for the scanner e2e test using zxing-wasm's writer.
import { writeBarcode, prepareZXingModule } from 'zxing-wasm/writer';
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const wasm = readFileSync(require.resolve('zxing-wasm/writer/zxing_writer.wasm'));
await prepareZXingModule({ overrides: { wasmBinary: wasm }, fireImmediately: true });

export const FIXTURES = [
  ['qr', 'QRCode', 'BITPOCKET-QR-TEST'],
  ['code128', 'Code128', 'SN-ABC12345'],
  ['code39', 'Code39', 'SN12345'],
  ['ean13', 'EAN13', '4006381333931'],
  ['datamatrix', 'DataMatrix', 'DM-TEST-123'],
];

for (const [name, format, text] of FIXTURES) {
  const r = await writeBarcode(text, { format, scale: 4 });
  if (r.error) throw new Error(`${name}: ${r.error}`);
  const png = await sharp(Buffer.from(r.svg))
    .flatten({ background: '#ffffff' })
    .extend({ top: 40, bottom: 40, left: 40, right: 40, background: '#ffffff' })
    .png()
    .toBuffer();
  writeFileSync(new URL(`../e2e/fixtures/${name}.png`, import.meta.url), png);
  console.log(name, format, text);
}
