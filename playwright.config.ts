import { defineConfig, devices } from '@playwright/test';

// CI runs the smoke tests in WebKit (closest to iOS Safari) and Chromium with an iPhone 17
// profile. Where WebKit can't be installed (some sandboxes), set PW_CHROMIUM_PATH to a local
// Chromium binary to run the Chromium project only.
const chromiumPath = process.env.PW_CHROMIUM_PATH;
const iphone = devices['iPhone 17'];
const PORT = 4173;
const BASE = '/bit-pocket/';

const chromium = {
  name: 'iphone-chromium',
  use: {
    ...iphone,
    browserName: 'chromium' as const,
    defaultBrowserType: 'chromium' as const,
    ...(chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {}),
  },
};
const webkit = { name: 'iphone-webkit', use: { ...iphone } };

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE}`,
    trace: 'off',
  },
  projects: chromiumPath ? [chromium] : [webkit, chromium],
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE}`,
    env: { BASE_PATH: BASE },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
