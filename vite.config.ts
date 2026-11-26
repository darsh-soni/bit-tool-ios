/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { LAUNCH_SCREENS, launchFile } from './scripts/devices.mjs';
import { libraryIndexPlugin } from './scripts/library-plugin.ts';
import { APP_NAME, APP_SHORT_NAME, APP_DESCRIPTION } from './src/app/brand.ts';

const base = process.env.BASE_PATH || '/bit-pocket/';
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

function gitSha(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'dev';
  }
}

// Strict CSP, injected only into production builds (Vite dev uses inline styles and HMR sockets).
// connect-src allows any HTTPS origin because RDAP redirects to whichever registry owns the
// domain or IP, and later phases test reachability of arbitrary hosts.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self' https:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-src 'none'",
].join('; ');

function htmlPlugin(): Plugin {
  return {
    name: 'bitpocket-html',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const tags = LAUNCH_SCREENS.map(
          (s) =>
            `<link rel="apple-touch-startup-image" href="${base}${launchFile(s)}" media="(device-width: ${s.w}px) and (device-height: ${s.h}px) and (-webkit-device-pixel-ratio: ${s.dpr}) and (orientation: portrait)">`,
        ).join('\n    ');
        let out = html
          .replace('<!-- launch-screens -->', tags)
          .replaceAll('%APP_NAME%', APP_NAME)
          .replaceAll('%APP_SHORT_NAME%', APP_SHORT_NAME)
          .replaceAll('%APP_DESCRIPTION%', APP_DESCRIPTION);
        if (!ctx.server) {
          out = out.replace(
            '<!-- csp -->',
            `<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
          );
        }
        return out;
      },
    },
  };
}

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __GIT_SHA__: JSON.stringify(gitSha()),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  build: {
    target: 'safari16',
    assetsInlineLimit: (file) => (file.endsWith('.wasm') ? false : undefined),
  },
  plugins: [
    preact(),
    libraryIndexPlugin(),
    htmlPlugin(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: base,
        name: APP_NAME,
        short_name: APP_SHORT_NAME,
        description: APP_DESCRIPTION,
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'any',
        background_color: '#002E62',
        theme_color: '#002E62',
        lang: 'en-CA',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Launch screens are fetched by iOS itself at install time; heavy packs load on demand.
        globIgnores: ['splash/**', '**/*.wasm'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && /\.(wasm|pack\.json|pack\.gz)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'bitpocket-packs' },
          },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
  },
});
