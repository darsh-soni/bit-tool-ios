import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { expectNoErrors, watchErrors } from './helpers';

const fixture = (n: string) => fileURLToPath(new URL(`./fixtures/${n}.png`, import.meta.url));

const CASES = [
  ['qr', 'QR code', 'BITPOCKET-QR-TEST'],
  ['code128', 'Code 128', 'SN-ABC12345'],
  ['code39', 'Code 39', 'SN12345'],
  ['ean13', 'EAN-13', '4006381333931'],
  ['datamatrix', 'Data Matrix', 'DM-TEST-123'],
] as const;

test('scanner decodes every target format from a photo with the self-hosted WASM', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost')) external.push(r.url());
  });
  await page.goto('./#/scan');
  await expect(page.getByRole('heading', { level: 1, name: 'Scanner' })).toBeVisible();
  const input = page.locator('input[type="file"]');
  for (const [file, label, text] of CASES) {
    await input.setInputFiles(fixture(file));
    await expect(page.getByRole('button', { name: `${label}: ${text}. Tap to copy.` })).toBeVisible(
      { timeout: 15_000 },
    );
  }
  expect(external, 'no CDN requests').toEqual([]);
  await expectNoErrors(errors);
});
