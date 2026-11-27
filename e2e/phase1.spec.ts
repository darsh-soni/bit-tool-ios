import { expect, test } from '@playwright/test';
import { expectNoErrors, mockInternet, watchErrors } from './helpers';

test.beforeEach(async ({ page }) => {
  await mockInternet(page);
});

test('subnet deep link computes the range', async ({ page }) => {
  await page.goto('./#/subnet?q=192.168.10.37%2F26');
  await expect(page.getByRole('button', { name: /^Network: 192\.168\.10\.0\./ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Broadcast: 192\.168\.10\.63\./ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Usable hosts: 62\./ })).toBeVisible();
});

test('generated passwords never reach the URL or storage', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./#/password');
  await expect(page.getByRole('heading', { level: 1, name: 'Password generator' })).toBeVisible();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const url = page.url();
  const stored = await page.evaluate(async () => {
    const ls = JSON.stringify({ ...localStorage });
    const dbs = await indexedDB.databases?.();
    return { ls, dbs: JSON.stringify(dbs ?? []) };
  });
  const text = (await page.locator('.mono').first().textContent())?.replace(/\s+/g, '') ?? '';
  expect(text.length).toBeGreaterThanOrEqual(8);
  expect(url).not.toContain(text);
  expect(stored.ls).not.toContain(text);
  await expectNoErrors(errors);
});

test('Library page renders with copyable code blocks', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./#/library/windows/network-commands');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Network troubleshooting commands' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy code' }).first()).toBeVisible();
  await expectNoErrors(errors);
});

test('search jumps to a Library section', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('searchbox', { name: 'Search tools and Library' }).fill('PoE classes');
  await expect(page.getByRole('link', { name: /PoE/i }).first()).toBeVisible();
});

test('ticket timer keeps running across a reload', async ({ page }) => {
  await page.goto('./#/timer?ticket=12345');
  await expect(page.getByRole('heading', { level: 1, name: 'Ticket timer' })).toBeVisible();
  const start = page.getByRole('button', { name: /^(Start|Start timer)/ }).first();
  await start.click();
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.getByText('12345').first()).toBeVisible();
});
