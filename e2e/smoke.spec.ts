import { expect, test } from '@playwright/test';
import { expectNoErrors, mockInternet, watchErrors } from './helpers';

test.beforeEach(async ({ page }) => {
  await mockInternet(page);
});

test('home renders with tabs, search and Paste & detect', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'BIT Pocket' })).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'Tabs' }).getByRole('link');
  await expect(tabs).toHaveText(['Home', 'Network', 'Field', 'Toolbox', 'Library']);
  await expect(page.getByRole('button', { name: 'Paste & detect' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
  // CSP is present in production builds.
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
  await expectNoErrors(errors);
});

test('primary action sits in the bottom half, targets are at least 44 pt', async ({ page }) => {
  await page.goto('./');
  const vh = page.viewportSize()!.height;
  const box = (await page.getByRole('button', { name: 'Paste & detect' }).boundingBox())!;
  expect(box.y).toBeGreaterThan(vh / 2);
  expect(box.height).toBeGreaterThanOrEqual(44);
  for (const tab of await page.getByRole('navigation', { name: 'Tabs' }).getByRole('link').all()) {
    expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

test('tabs navigate and show the registry tiles', async ({ page }) => {
  await page.goto('./');
  await page
    .getByRole('navigation', { name: 'Tabs' })
    .getByRole('link', { name: 'Network' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Network' })).toBeVisible();
  await expect(page.getByRole('link', { name: /DNS lookup/ })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Tabs' })
    .getByRole('link', { name: 'Toolbox' })
    .click();
  await expect(page.getByRole('link', { name: /Diagnostics/ })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Tabs' })
    .getByRole('link', { name: 'Library' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
});

test('search finds tools by alias', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('searchbox', { name: 'Search tools and Library' }).fill('nslookup');
  await expect(page.getByRole('link', { name: /DNS lookup/ })).toBeVisible();
});

test('Paste & detect suggests tools with the input prefilled', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: async () => 'user@example.com', writeText: async () => {} },
    });
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Paste & detect' }).click();
  const sheet = page.getByRole('dialog', { name: 'Paste & detect' });
  await expect(sheet.getByRole('heading', { name: /Email address/ })).toBeVisible();
  await sheet.getByRole('link', { name: /DNS lookup/ }).click();
  await expect(page).toHaveURL(/#\/dns\?d=example\.com$/);
  await expect(page.getByRole('heading', { level: 1, name: 'DNS lookup' })).toBeVisible();
});

test('Paste & detect falls back to manual entry when the clipboard is blocked', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: async () => {
          throw new DOMException('denied', 'NotAllowedError');
        },
      },
    });
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Paste & detect' }).click();
  const sheet = page.getByRole('dialog', { name: 'Paste & detect' });
  await sheet.getByLabel('Text to detect').fill('10.0.0.0/8');
  await sheet.getByRole('button', { name: 'Detect' }).click();
  await expect(sheet.getByRole('link', { name: /Subnet calculator/ })).toBeVisible();
});

test('favourites: star a tool, it appears on Home', async ({ page }) => {
  await page.goto('./#/subnet');
  await page.getByRole('button', { name: 'Add to favourites' }).click();
  await expect(page.getByRole('button', { name: 'Remove from favourites' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Tabs' }).getByRole('link', { name: 'Home' }).click();
  await expect(
    page
      .getByRole('region', { name: 'Favourites' })
      .getByRole('link', { name: /Subnet calculator/ }),
  ).toBeVisible();
});

test('settings: appearance override and version', async ({ page }) => {
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await page.getByRole('radio', { name: 'Dark' }).check({ force: true });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('radio', { name: 'Light' }).check({ force: true });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('radio', { name: 'System' }).check({ force: true });
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  await expect(page.getByText(/^\d+\.\d+\.\d+ \(/)).toBeVisible();
});

test('diagnostics deep link probes every service', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./#/diagnostics');
  await expect(page.getByRole('heading', { level: 1, name: 'Diagnostics' })).toBeVisible();
  const services = page.getByRole('region', { name: 'Live services' });
  await expect(services.getByText('OK', { exact: true })).toHaveCount(15);
  await expect(
    page.getByRole('region', { name: 'This device' }).getByText('Running standalone'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy report' })).toBeEnabled();
  await expectNoErrors(errors);
});

test('unknown routes show not found', async ({ page }) => {
  await page.goto('./#/nope');
  await expect(page.getByRole('heading', { level: 1, name: 'Not found' })).toBeVisible();
});
