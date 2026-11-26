import { expect, test } from '@playwright/test';
import { readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expectNoErrors, mockInternet, watchErrors } from './helpers';

// Every folder in src/tools is a registered tool; open each one and check it renders cleanly.
const toolsDir = fileURLToPath(new URL('../src/tools', import.meta.url));
const ids = readdirSync(toolsDir).filter((d) => existsSync(`${toolsDir}/${d}/meta.ts`));

for (const id of ids) {
  test(`tool ${id} opens without errors`, async ({ page }) => {
    await mockInternet(page);
    const errors = watchErrors(page);
    await page.goto(`./#/${id}`);
    await expect(page.locator('h1').first()).toBeAttached();
    // Give lazy chunks and first effects a moment.
    await page.waitForTimeout(400);
    await expect(page.getByRole('heading', { level: 1, name: 'Not found' })).toHaveCount(0);
    await expectNoErrors(errors);
  });
}
