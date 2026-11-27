import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('encrypted backup round-trips and rejects a wrong passphrase', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Download capture is only reliable in Chromium');
  await page.addInitScript(() => {
    // Force the download path instead of the share sheet.
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
  });
  // Create something to back up: a favourite.
  await page.goto('./#/subnet');
  await page.getByRole('button', { name: 'Add to favourites' }).click();

  await page.goto('./#/settings');
  await page.getByRole('button', { name: /Export encrypted backup/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Encrypted backup' });
  await sheet.getByLabel('Passphrase', { exact: true }).fill('correct horse battery');
  await sheet.getByLabel('Repeat passphrase').fill('correct horse battery');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30_000 }),
    sheet.getByRole('button', { name: 'Encrypt and export' }).click(),
  ]);
  const path = await download.path();
  const text = readFileSync(path, 'utf8');
  expect(JSON.parse(text).format).toBe('bitpocket-backup-encrypted');
  expect(text).not.toContain('subnet');

  // Remove the favourite, then restore.
  await page.goto('./#/subnet');
  await page.getByRole('button', { name: 'Remove from favourites' }).click();
  await page.goto('./#/settings');
  await page.locator('input[type="file"][accept*="json"]').setInputFiles(path);
  const unlock = page.getByRole('dialog', { name: 'Unlock backup' });
  await unlock.getByLabel('Passphrase', { exact: true }).fill('wrong passphrase');
  await unlock.getByRole('button', { name: 'Unlock and restore' }).click();
  await expect(unlock.getByRole('alert')).toContainText(/Wrong passphrase/, { timeout: 30_000 });
  await unlock.getByLabel('Passphrase', { exact: true }).fill('correct horse battery');
  await unlock.getByRole('button', { name: 'Unlock and restore' }).click();
  await expect(page.getByText(/Backup restored/)).toBeVisible({ timeout: 30_000 });
  await page.goto('./');
  await expect(
    page
      .getByRole('region', { name: 'Favourites' })
      .getByRole('link', { name: /Subnet calculator/ }),
  ).toBeVisible();
});
