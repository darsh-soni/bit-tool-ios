# BIT Pocket

An offline-first iPhone web app for MSP field techs at Bercell Integrated Technologies (BIT):
network, DNS and email checks, a barcode and serial scanner, generators, calculators, an offline
reference library and ticket helpers. It runs as a Home Screen web app on iOS and is hosted as
static files on GitHub Pages. There's no backend, no analytics and no accounts; anything you
enter stays on the device.

> Working name. Change it in one place: `src/app/brand.ts`.

## What's in it (v0.3.0)

| Tab     | Tools                                                                                                                                                                                                                                                         |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home    | Search, Paste & detect, favourites, recently used, recent results, Quick links, Message templates, Phone directory, Client quick cards                                                                                                                        |
| Network | Domain overview, My connection, DNS lookup, WHOIS (RDAP), M365 tenant, DNS propagation, Certificate lookup, Mail & M365 health, Email header analyzer, Subnet calculator, MAC lookup, VLSM planner, IPv6 helper, Reachability test, Speed test, Vendor status |
| Field   | Scanner, Serial capture, Wi-Fi QR, Photo markup, Show screen, Ticket timer, Site checklists, On-call log                                                                                                                                                      |
| Toolbox | Password and passphrase generators, GUID, Encoders, Time converter, Bytes & transfer time, JWT decoder, Hash, RAID calculator, PoE budget, JSON & text tools, Diagnostics                                                                                     |
| Library | Ports and protocols, Windows, Microsoft 365 and Entra, Cabling and Wi-Fi, macOS, Email codes, DHCP and VoIP, HTTP                                                                                                                                             |

Backups can be exported plain or encrypted with a passphrase (Settings → Backup).

Every result row copies on tap, and every tool can copy its result as a ticket note or an ITGlue
note, or share it. Every tool except live lookups works offline.

The full product brief is in [`docs/PLAN.md`](docs/PLAN.md). Contributor and agent notes are in
[`CLAUDE.md`](CLAUDE.md).

## Local development

Requirements: Node 26 (current LTS; see `.nvmrc`) and npm.

```bash
npm ci
```

```bash
npm run dev
```

Then open <http://localhost:5173/bit-pocket/>. To try it on your iPhone over Wi-Fi, run
`npm run dev -- --host` and open the printed network address. Camera and clipboard need HTTPS
on iOS, so test the scanner and Paste & detect on the deployed site.

| Command             | What it does                                                    |
| ------------------- | --------------------------------------------------------------- |
| `npm run dev`       | Dev server with hot reload (no CSP, no service worker)          |
| `npm run build`     | Production build into `dist/` (CSP, service worker, precache)   |
| `npm run preview`   | Serve the production build locally                              |
| `npm run check`     | Lint, typecheck, unit tests and build: run before every commit  |
| `npm test`          | Vitest unit tests                                               |
| `npm run e2e`       | Playwright smoke tests (iPhone 17 profile, WebKit and Chromium) |
| `npm run format`    | Prettier                                                        |
| `npm run assets`    | Regenerate icons and launch screens from the SVG source (sharp) |
| `npm run packs:oui` | Rebuild the MAC vendor pack (`public/packs/oui.pack.gz`)        |

Playwright needs its browsers once: `npx playwright install --with-deps webkit chromium`. If
WebKit can't be installed on your machine, run Chromium only:
`PW_CHROMIUM_PATH=/path/to/chrome npm run e2e`.

### Adding a tool

Create `src/tools/<id>/` with `meta.ts` (name, aliases, tab, icon, summary, offline, phase,
detects), `view.tsx`, `logic.ts` and `logic.test.ts`. The home grid, tabs, search, routes and
Paste & detect pick it up from the registry automatically. A folder with only `meta.ts` shows
as a "Soon" tile.

## Deployment (GitHub Pages)

Pushing to `main` runs `.github/workflows/deploy.yml`: lint, typecheck, unit tests, build, then
deploy to GitHub Pages. Pull requests run `.github/workflows/ci.yml` (checks plus the Playwright
smoke tests in WebKit and Chromium).

One-time setup: in the repository on GitHub, open **Settings → Pages**, and under **Build and
deployment → Source** choose **GitHub Actions**.

The site is served from `https://<user>.github.io/<repo>/`. The workflow sets Vite's `base`
from the repository name automatically, so this repo deploys to `/bit-tool-ios/`. Locally the
default is `/bit-pocket/`.

### Version stamp

Every build shows `version (short SHA, build date)` in Settings, taken from `package.json`, git
and the build clock. Bump `version` in `package.json` for releases.

### Custom domain

1. Add the domain under **Settings → Pages → Custom domain** and create the DNS record GitHub
   asks for (a `CNAME` to `<user>.github.io` for a subdomain).
2. Add a file `public/CNAME` containing just the domain name.
3. Create a repository variable **Settings → Secrets and variables → Actions → Variables →
   New repository variable**: name `BASE_PATH`, value `/`.
4. Push to `main`.

For local builds: `BASE_PATH=/ npm run build`.

> **Warning: changing the site address empties the installed app.** iOS keeps a web app's
> storage (favourites, recent results, settings, offline packs, and in later phases serial
> batches, timers, templates and contacts) per site address. Moving from
> `github.io/<repo>/` to a custom domain, renaming the repo, or changing `BASE_PATH` gives you a
> new, empty app. Before you move: **Settings → Backup → Export backup**, then install the app
> again from the new address and use **Restore from file…**.

## Installing on iPhone

1. Open the site in **Safari**.
2. Tap **Share** (on iOS 26 it may be under the **•••** button).
3. Tap **Add to Home Screen**, make sure **Open as Web App** is on, then tap **Add**.
4. Open it once while online so it caches everything. After that it works in airplane mode.
5. Optional: **Settings → Storage → Request persistent storage**, and **Settings → Offline
   packs → Download** for the scanner engine.

When a new version is deployed, the app shows **Update ready, tap to reload** at the top.

### iPhone limits worth knowing

- Deep links (`#/dns?d=example.com`) and iOS Shortcuts open in Safari, not in the installed app.
- Safari can't clear the clipboard, so after copying a password, copy something else when done.
- Torch control from the web camera API isn't available on every iPhone; the scanner says so
  and you can use Control Centre's flashlight instead.
- There's no Vibration API on iOS, so feedback is visual.

## Brand assets

The app icon and launch screens are generated from a placeholder (`public/icon.svg`, a navy
square with a white "BIT" wordmark). To use the official logo, save it as
`public/brand/icon.svg` and run `npm run assets`.

## Security and privacy

- Public repo and public site: never commit client names, IP addresses, hostnames,
  credentials or internal documents. The only BIT address in the code is the BIT Tools Portal.
- No password vault: generated passwords are shown, copied or displayed, then discarded.
- Strict Content Security Policy (meta tag in production builds); no runtime CDNs. The barcode
  WASM is bundled and cached on the device.
- Live lookups go straight from the phone to public services (Cloudflare DNS, Google DNS,
  rdap.org, ipify, Microsoft, Cloudflare Speed). Settings → Diagnostics shows exactly which
  ones work from your network.

## Credits

Built with [Preact](https://preactjs.com), [Vite](https://vite.dev),
[Dexie](https://dexie.org), [MiniSearch](https://lucaong.github.io/minisearch/),
[barcode-detector](https://github.com/Sec-ant/barcode-detector) and
[zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (ZXing C++),
[Lucide](https://lucide.dev) icons and [Workbox](https://developer.chrome.com/docs/workbox).
