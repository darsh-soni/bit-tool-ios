# Build BIT Pocket: an offline-first iPhone PWA for IT field techs

You're building **BIT Pocket** (working name; keep it in one constant so it's easy to change). It's a Progressive Web App that I'll host on GitHub Pages and use as a Home Screen web app on my iPhone (iOS 26). It's a pocket toolkit for an MSP field tech at Bercell Integrated Technologies (BIT): network, DNS and email checks, a barcode and serial scanner, generators, calculators, an offline reference library and ticket helpers. It's the phone companion to our internal BIT Tools Portal, which needs Microsoft sign-in and isn't part of this build.

This is a multi-session project. This brief is the source of truth.

## How to work

1. **Save the brief first.** Save this entire prompt as `docs/PLAN.md`. Then write a concise `CLAUDE.md` (under 100 lines) with the product rules, stack, structure, design tokens, conventions, a pointer to `docs/PLAN.md`, and a "Status" section you update at the end of every milestone. Then start building.
2. Check the current stable version of every package before installing it; don't rely on memory. Use the current Node LTS.
3. Keep a todo list. Commit locally after each working step with clear messages. **Ask me before pushing** or before adding any paid service.
4. Run typecheck, tests and build before calling anything done.
5. **Stop at the end of Milestone 1** and give me the checklist described there. Don't start Phase 1 until I confirm.
6. When iPhone Safari can't do something, don't fake it. Show the limit in the UI and offer the nearest workaround.

## Product rules (non-negotiable)

- **Offline first.** Every tool except live lookups works with no connection. Live lookups show a clear offline state.
- **No backend.** Static files only. Live lookups call public, CORS-enabled HTTPS services directly from the phone.
- **Public repo, public site.** Never commit client names, IP addresses, hostnames, credentials or internal documents. The only BIT URL allowed is the BIT Tools Portal address. User data ships empty; I enter my own on the device.
- **No secrets stored.** Generated passwords are shown, copied or put on the Show screen, then discarded. No password vault. After copying a password, remind me the clipboard can't be cleared automatically.
- **No analytics, no ads, no runtime CDNs.** Self-host everything (system fonts; bundled WASM). Strict Content Security Policy via meta tag.
- **One hand, three taps.** Primary actions in the bottom half of the screen. Touch targets at least 44 pt. Any tool reachable in three taps or fewer from launch.
- **Copy out.** Every result row copies on tap. Every tool can export its result as plain text ("Copy as ticket note", "Copy as ITGlue note") and share it with `navigator.share`.

## Tech stack

| Layer | Choice |
| --- | --- |
| Build | Vite + TypeScript (strict) |
| UI | Preact + @preact/signals |
| Routing | Hash routes such as `#/dns?d=bercell.com&t=MX`, with a tiny custom router (GitHub Pages can't rewrite URLs) |
| PWA | vite-plugin-pwa (Workbox), `registerType: 'prompt'`, with an "Update ready, tap to reload" banner |
| Storage | IndexedDB via Dexie (database name `bitpocket`). Any localStorage keys start with `bitpocket:`, because other Pages sites on the same github.io address share storage |
| Search | MiniSearch, index built from the tool registry and Library at build time |
| Scanner | `barcode-detector` polyfill (zxing-wasm), WASM self-hosted and lazy-loaded |
| Icons | Lucide (tree-shaken). Not SF Symbols |
| Styles | Plain CSS with custom properties (tokens below). No CSS framework |
| Tests | Vitest for logic; Playwright with WebKit and a current iPhone device profile for smoke tests |
| Deploy | GitHub Actions to GitHub Pages (`actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages`) on push to `main`, plus a CI job running typecheck, tests and build on pull requests |

- Vite `base` comes from env `BASE_PATH` (default `/bit-pocket/`; `/` for a custom domain).
- Stamp the version (package version, short git SHA, build date) into the app.
- Performance budget: initial JS 100 KB gzipped or less. Every tool is a lazy-loaded chunk. Heavy packs (scanner WASM, MAC vendor list) download on first use, then stay cached.

## Project structure

```
src/
  app/          shell, router, tab bar, search, paste-detect, toasts, settings, install card, update banner
  ui/           design-system components
  tools/<id>/   view.tsx, logic.ts, logic.test.ts, meta.ts
  library/      Markdown cheat sheets (frontmatter: title, pack, tags)
  lib/          doh.ts, rdap.ts, fetcher.ts, export.ts, storage.ts, detect.ts
public/         manifest, icons, launch screens, brand/
scripts/        build-time asset scripts (icons, launch screens, MAC vendor pack)
```

Tool registry: each `meta.ts` exports `{ id, name, aliases, tab, icon, summary, offline, phase, detects }`, where `tab` is one of home, network, field, toolbox, library and `detects` lists the input kinds the tool accepts. The home grid, search, routes and Paste & detect are all generated from the registry, so adding a tool means adding a folder.

## Design language: "Navy Glass"

A native-feeling iOS utility in BIT colours. Dark by default (follows `prefers-color-scheme`), light fully supported, plus a manual override in Settings.

Colour tokens (CSS custom properties). All text pairs pass WCAG AA on `surface`:

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| bg | #F2F4F8 | #060D1A | App background |
| surface | #FFFFFF | #0F1B2E | Cards, grouped lists |
| surface-2 | #E8ECF2 | #172740 | Inputs, pressed rows |
| text | #333333 | #EEF2F7 | Body text |
| text-2 | #5F6670 | #A3ACB9 | Labels, captions |
| brand | #002E62 | #7DB0F0 | Primary buttons, active tab, links |
| ok | #1E7E34 | #3DD68C | Pass results |
| warn | #B35400 | #FFA552 | Warnings |
| fail | #B02A37 | #FF6B6B | Failures |
| separator | #D5DBE3 | #24344F | Hairlines |

BIT's brand green #28A745 and orange #E8740C may be used as fills or icons only, never as text.

**Type**
- Interface: `system-ui, -apple-system`. Set the root with `font: -apple-system-body` so Dynamic Type works, and size everything else in rem.
- Values (IPs, hashes, serials, passwords): `ui-monospace` with `font-variant-numeric: tabular-nums slashed-zero`.
- iOS scale: Large Title 34/700, Title 22/600, Headline 17/600, Body 17, Subhead 15, Footnote 13, Caption 12.
- Passwords display in groups of four, digits in `brand`, symbols in `warn`.

**Layout**
- `viewport-fit=cover` with `env(safe-area-inset-*)` padding everywhere it matters.
- Translucent bottom tab bar (`backdrop-filter: blur(20px) saturate(180%)`), five tabs.
- Large titles that collapse into the top bar on scroll.
- Grouped inset lists for inputs and results. Tool tiles in two columns, three at 430 px wide or more, or in landscape.
- 16 pt side margins, 8 pt spacing grid, 12 pt card radius, 10 pt input radius, pill chips.
- Run, Scan and Copy buttons sit just above the tab bar. Destructive actions never at the bottom edge.

**Components:** ToolTile; InputRow (label above, large field, Paste button, correct `inputmode`, `autocapitalize="off"`, `autocorrect="off"`, `spellcheck="false"`, and `inputmode="decimal"` for IPv4); ResultRow (label, mono value, copy icon, whole row tappable); StatusPill (icon plus OK/Warn/Fail plus a one-line fix; never colour alone); BottomSheet; SegmentedControl; Toast ("Copied", 1.5 s, just under the Dynamic Island); OfflineBanner; EmptyState (a tappable sample input such as "Try bercell.com"). Toggles use `<input type="checkbox" switch>`.

**Motion:** same-document View Transitions, 200 to 250 ms, off under `prefers-reduced-motion`. iOS has no Vibration API, so feedback is visual (the copy icon morphs into a check).

**iPhone details**
- 180×180 `apple-touch-icon`; manifest icons at 192 and 512 plus a maskable 512; SVG favicon.
- `apple-mobile-web-app-capable` and `mobile-web-app-capable` meta tags, status bar style `black-translucent`, `theme-color` for each colour scheme.
- Navy `apple-touch-startup-image` launch screens for current iPhone screen sizes (portrait), generated by a script from an SVG source.
- Placeholder app icon: a navy (#002E62) square with a white "BIT" wordmark, as SVG. Leave `public/brand/` for me to drop in the official logo later.
- VoiceOver labels on every icon-only button.

## App structure

Tabs: **Home** (search, Paste & detect, favourites with drag-to-reorder, last 20 results, quick links, Settings gear), **Network**, **Field**, **Toolbox**, **Library**.

- **Search:** fuzzy search across tool names, aliases and Library pages.
- **Paste & detect:** one button reads the clipboard with `navigator.clipboard.readText()` (iOS shows its own Paste callout), classifies the text (domain, email address, IPv4, IPv6, CIDR, MAC, JWT, Base64, URL-encoded text, email headers, GUID, Unix time) and offers the matching tools with the input filled in. `detect.ts` needs thorough tests.
- **Settings:** appearance (system, light, dark); DNS resolver (Cloudflare or Google); offline packs (download, clear, sizes); backup and restore (JSON export through the share sheet or a download, import through a file picker); request persistent storage (`navigator.storage.persist()`); check for updates; version; About.
- **Install card:** shown only when not running standalone (`display-mode: standalone` or `navigator.standalone`). Explains Share, Add to Home Screen, Open as Web App.
- **Deep links:** every tool reads its inputs from the hash query string so links and iOS Shortcuts can prefill it. (On iOS these open in Safari, not the installed app; that's fine for stateless tools.)

## Live services (called directly from the phone)

- DNS-over-HTTPS JSON: Cloudflare `https://cloudflare-dns.com/dns-query?name=…&type=…` with header `accept: application/dns-json`; Google `https://dns.google/resolve?name=…&type=…`.
- RDAP: `https://rdap.org/domain/{domain}` and `https://rdap.org/ip/{ip}` (redirects to the right registry).
- Public IP: `https://1.1.1.1/cdn-cgi/trace`, falling back to `https://api64.ipify.org?format=json` and `https://api.ipify.org?format=json`.
- Microsoft tenant (Phase 2): `https://login.microsoftonline.com/{domain}/v2.0/.well-known/openid-configuration`.
- Speed test (Phase 2): Cloudflare's open-source `@cloudflare/speedtest`.

All lookups go through one `fetcher.ts` wrapper with an 8 s timeout, abort support, offline detection and errors that name the provider. Every tool shows which provider answered.

## Milestone 1 = Phase 0 (build this now)

1. Scaffold the project and tooling: lint, format, Vitest, Playwright.
2. GitHub Actions: Pages deploy on push to `main`, CI on pull requests.
3. Manifest, icons, launch screens, meta tags, CSP, service worker with precache, the update banner and the install card.
4. App shell: five tabs, colour tokens in light and dark, typography, the core components above, router, registry, search, Paste & detect (detection and suggestions), Settings with appearance, persistent storage, update check and version.
5. **Diagnostics screen** at `#/diagnostics`, linked from Settings. It calls every live service above from the device and shows, per endpoint: reachable, CORS-readable, HTTP status, latency, and a short sample of the response. It also reports: running standalone or not, iOS version from the user agent, Screen Wake Lock available, camera available, storage estimate and persisted state, and service worker state. A "Copy report" button copies it all. This is how I'll check every API on my real iPhone.
6. **Scanner spike** at `#/scan`: rear-camera preview plus the barcode-detector polyfill decoding QR, Code 128, Code 39, EAN-13 and Data Matrix, showing the decoded text and format.
7. README: local development, deployment, installing on iPhone, changing `BASE_PATH` for a custom domain, and a warning that changing the site address makes the installed app start with empty storage.

**Then stop** and give me:
- the exact steps to turn on GitHub Pages (source: GitHub Actions) in the repo settings, and
- a 10-point checklist to test on my iPhone: install from Safari; launch in airplane mode; light and dark; Dynamic Type at a large size; safe areas on a Dynamic Island phone; the diagnostics results; the scanner on real serial labels; Paste & detect; the update banner after a second deploy; VoiceOver on the home screen.

## Phase 1 scope (only after I confirm Milestone 1)

Build in this order, one commit per tool. Each tool gets unit tests for its logic, an empty state with a sample input, correct offline behaviour, "Copy as ticket note" and deep-link support.

### Network

- **My connection:** public IPv4 and IPv6, ISP and ASN (RDAP on the IP), whether IPv6 works.
- **DNS lookup:** A, AAAA, CNAME, MX, TXT, NS, SOA, SRV, CAA and PTR (automatic reverse lookup when given an IP); TTLs; resolver picker; tap any value to copy.
- **Mail & M365 health** (the headline feature). For one domain, grade each check OK, Warn or Fail with a one-line fix:
  - MX exists and points to `*.mail.protection.outlook.com`. Warn if a third-party filter is in front, and name it when recognisable.
  - SPF: exactly one `v=spf1` record; includes `spf.protection.outlook.com`; recursive count of DNS-lookup mechanisms (include, a, mx, ptr, exists, redirect) is 10 or fewer; ends in `-all` or `~all` (warn on `?all`, fail on `+all`); flag `ptr`.
  - DMARC at `_dmarc.`: exists; policy `none` is Warn, `quarantine` or `reject` is OK; `rua` present; `pct` under 100 is Warn.
  - DKIM: `selector1._domainkey` and `selector2._domainkey` are CNAMEs pointing at Microsoft. Check Microsoft's current documentation for the accepted target formats; both the older `*.onmicrosoft.com` style and a newer style exist.
  - `autodiscover` CNAME points to `autodiscover.outlook.com`.
  - `enterpriseregistration` points to `enterpriseregistration.windows.net` and `enterpriseenrollment` to `enterpriseenrollment.manage.microsoft.com` (Info, not Fail, when missing).
  - Unit-test the SPF parser and every grader with fixtures.
- **WHOIS (RDAP):** registrar, created and expiry dates (Warn under 30 days), nameservers, status and transfer locks.
- **Subnet calculator:** CIDR, mask and wildcard in any direction; network, broadcast, first and last usable, host count; /31 and /32 handled correctly; "is this IP in this subnet?". Exhaustive unit tests.
- **MAC lookup:** vendor from an offline OUI pack that a script builds from the IEEE OUI CSV (fallback: Wireshark's `manuf` file), compacted and gzipped, downloaded on first use. Format converter for aa:bb:cc:dd:ee:ff, AA-BB-CC-DD-EE-FF, aabb.ccdd.eeff and bare hex. Flag locally administered (randomised) MACs.

### Field

- **Scanner:** the production version of the spike. Single and continuous modes, an on-screen tick per read, de-duplication, history.
- **Serial capture:** batches (for example "Box 1" or "Site visit"), each with rows of serial, model, MAC, notes and an optional photo (`<input type="file" accept="image/*" capture="environment">`, downscaled before storing). Scan or type each field. Export as CSV, plain text, and a JSON manifest shaped `{ shipment, boxes: [{ name, items: [{ model, serial, mac?, notes? }] }] }`.
- **Wi-Fi QR:** read `WIFI:` QR codes (show network name, security and password, each copyable) and generate them (name, security, password, hidden) as a printable sign using `window.print()` and a print stylesheet.
- **Show screen:** full-screen text that auto-fits as large as possible, black on white or white on black, kept awake with Screen Wake Lock (a clear message if unsupported). Also works as a plain white light.
- **Ticket timer:** several timers by ticket number, with notes. Stores start and stop timestamps in IndexedDB so it stays correct if iOS closes the app. A daily summary to copy for time entry.

### Toolbox

- **Password generator:** `crypto.getRandomValues` with rejection sampling (no modulo bias); length; character sets; exclude look-alikes (0/O, 1/l/I); a "read over the phone" mode; a Microsoft 365-friendly preset; grouped display; a Show-screen button. Never stored.
- **Passphrase generator:** the EFF large word list (bundled, with credit), word count, separator, capitalisation, optional number.
- **Encoders:** Base64 (UTF-8 safe), URL, HTML entities and hex, both directions.
- **Time converter:** Unix seconds and milliseconds to ISO and local time and back; America/Toronto to UTC and back; adding and subtracting durations.
- **GUID:** generate one or many; validate; upper, lower and braced formats.
- **Bytes and transfer time:** KB/KiB through TB/TiB, bits and bytes, and "how long to move X GB over Y Mbps" with an efficiency factor.

### Home helpers

- **Quick links:** a user-editable list (name, URL, icon). Ship only public defaults: Microsoft 365 admin center, Entra admin center, Intune admin center, Exchange admin center, and BIT Tools Portal (`https://www.bittools7064.org`). I'll add ITGlue, Datto RMM and the rest myself.
- **Message templates:** user-editable templates with `{placeholders}` filled in through a small form. Ship generic examples: password reset notice, new user welcome, how to report a phishing email, outage notice, "on my way" ETA, ticket closure. Send through the share sheet.
- **Phone directory:** contacts I enter myself, with `tel:` links. Ships empty.
- **Copy as ITGlue note:** one shared exporter that formats any tool result as a titled section with the date, inputs, results and notes.

### Library v1

Markdown, offline, searchable, with a copy button on every code block. Four packs:
- Ports and protocols
- Windows: Run and `ms-settings:` shortcuts, network commands, key Event IDs
- Microsoft 365 and Entra: PowerShell one-liners and admin center URLs
- Cabling and Wi-Fi: T568A/B, PoE classes and wattages, fibre types and connector colours, Wi-Fi channels for 2.4, 5 and 6 GHz

General knowledge only, nothing client-specific. Only include facts you're confident in. Mark anything uncertain with `<!-- verify -->` and list those items in your summary.

## Later phases (don't build yet; keep for reference)

- **Phase 2:** DNS propagation check, Microsoft tenant lookup, reachability/allowlist test (timed requests to lists of hosts for Microsoft 365, Teams, Datto RMM, Addigy and INKY, plus custom lists), speed test with per-site history, VLSM planner, IPv6 helper, hash tool (SubtleCrypto, text and files), JWT decoder, email header analyzer, RAID and storage calculator, PoE budget calculator, JSON and text tools, site checklists with templates, photo markup with blur, client quick cards (stored only on the device), vendor status board, on-call incident log, encrypted backups (AES-GCM with a passphrase via WebCrypto), Library packs for macOS, email codes, DHCP and VoIP, and HTTP.
- **Phase 3:** patch panel and port map, bubble level and compass, UPS runtime, cron and regex helpers, team notes in the Library, a full accessibility pass.
- **Phase 4:** a bridge to a BIT Tools API with Entra sign-in (MSAL.js, tokens in memory only) for ping, traceroute, port checks, certificate checks, ITGlue search and posting, and push alerts for domain and certificate expiry.

## Out of scope

Credential storage of any kind; remote control or RMM actions; NFC, Bluetooth and serial-console tools (native apps only); LAN scanning and Wake-on-LAN without the Phase 4 server; Android- or desktop-specific tuning.
