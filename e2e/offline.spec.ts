import { expect, test } from '@playwright/test';

// Service-worker offline behaviour is only reliably scriptable in Chromium under Playwright.
test('works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker control is Chromium-only in Playwright');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // First load isn't controlled yet; reload so the SW serves the page.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'BIT Pocket' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Tabs' })
    .getByRole('link', { name: 'Toolbox' })
    .click();
  await page.getByRole('link', { name: /Diagnostics/ }).click();
  await expect(
    page
      .getByRole('region', { name: 'Live services' })
      .getByText('Offline', { exact: true })
      .first(),
  ).toBeVisible();
});
