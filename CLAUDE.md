# BIT Pocket — agent guide

Offline-first iPhone PWA (GitHub Pages, Home Screen web app) for Bercell Integrated Technologies
field techs. **Source of truth: `docs/PLAN.md`** (the full brief). Read it before starting a phase.
Product name lives only in `src/app/brand.ts`.

## Product rules (non-negotiable)

- Offline first: every tool except live lookups works with no connection; lookups show an offline state.
- No backend. Static files only; live lookups hit public CORS HTTPS services via `src/lib/fetcher.ts`.
- Public repo: never commit client names, IPs, hostnames, credentials or internal docs. Only BIT URL
  allowed: the BIT Tools Portal (`BIT_TOOLS_PORTAL_URL`). User data ships empty.
- No secrets stored. Passwords: show/copy/Show-screen, then discard; remind that iOS can't clear clipboard.
- No analytics, ads or runtime CDNs. Self-host everything (system fonts, bundled WASM). Strict CSP (meta, build only).
- One hand, three taps: primary actions bottom half (ActionBar), targets ≥ 44 pt, any tool ≤ 3 taps.
- Copy out: every result row copies on tap; every tool exports "Copy as ticket note"/"Copy as ITGlue note" + share.
- If iOS Safari can't do something, say so in the UI and offer the nearest workaround. Never fake it.
- Ask before pushing or adding any paid service. Commit locally after each working step.

## Stack (versions checked 2026-11-26)

Node 26 LTS · Vite 8 · TypeScript 6.0 strict (not 7: typescript-eslint supports < 6.1) · Preact 11 +
@preact/signals · vite-plugin-pwa 2 (Workbox, `registerType: 'prompt'`) · Dexie 4 (DB `bitpocket`) ·
MiniSearch 7 · barcode-detector 3 ponyfill (zxing-wasm, WASM self-hosted via `?url`) · lucide-preact ·
Vitest 5 (+ fake-indexeddb) · Playwright 1.65 (WebKit in CI; local sandbox uses Chromium) · ESLint 10 + Prettier.

## Commands

`npm run dev` · `npm run check` (lint + typecheck + test + build) · `npm run e2e` (needs a build;
set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` where WebKit can't install) · `npm run assets`
(regenerate icons + launch screens with sharp; uses `public/brand/icon.svg` if present).
`BASE_PATH` env sets Vite `base` (default `/bit-pocket/`; CI uses `/<repo>/` or repo variable `BASE_PATH`).

## Structure

```
src/app/      shell, router, tabs, registry, search, paste-detect, toasts, settings, install card, update banner
src/ui/       design-system components (Screen, Section, InputRow, ResultRow, StatusPill, BottomSheet, …)
src/tools/<id>/ meta.ts (+ view.tsx, logic.ts, logic.test.ts). meta-only folder = "coming soon" tile
src/library/  Markdown pages (frontmatter: title, pack, tags); index built by scripts/library-plugin.ts
src/lib/      fetcher, doh, rdap, detect, export, storage, frontmatter (pure, unit-tested)
public/       icon.svg, icons/, splash/, brand/ (drop official logo here)   scripts/  build-time asset scripts
e2e/          Playwright smoke tests
```

## Conventions

- Registry: `meta.ts` default-exports `ToolMeta` `{ id, name, aliases, tab, icon, summary, offline, phase, detects, input? }`.
  Home grid, search, routes and Paste & detect all derive from it. Views are lazy chunks.
- Routes are hash routes `#/<id>?param=…`; tools read inputs from `useParams()` so deep links prefill.
- localStorage only through `getSetting/setSetting` (prefix `bitpocket:`); ESLint enforces it.
- Lookups only through `fetcher.ts` (8 s timeout, abort, offline, provider-named errors); show the provider.
- Values in `.mono` (ui-monospace, tabular-nums slashed-zero). Sizes in rem; root uses `-apple-system-body`.
- Icon-only buttons need `aria-label`. Toggles use `<input type="checkbox" switch>`.
- Initial JS ≤ 100 KB gzip. Heavy packs (WASM, OUI list) load on first use, cached as `bitpocket-packs`.
- Tests: logic in `*.test.ts` next to code. Mark uncertain reference facts with `<!-- verify -->`.

## Design tokens ("Navy Glass", `src/app/tokens.css`)

| token                                                                                                       | light                       | dark                        |
| ----------------------------------------------------------------------------------------------------------- | --------------------------- | --------------------------- |
| bg                                                                                                          | #F2F4F8                     | #060D1A                     |
| surface                                                                                                     | #FFFFFF                     | #0F1B2E                     |
| surface-2                                                                                                   | #E8ECF2                     | #172740                     |
| text                                                                                                        | #333333                     | #EEF2F7                     |
| text-2                                                                                                      | #5F6670                     | #A3ACB9                     |
| brand                                                                                                       | #002E62                     | #7DB0F0                     |
| ok / warn / fail                                                                                            | #1E7E34 / #B35400 / #B02A37 | #3DD68C / #FFA552 / #FF6B6B |
| separator                                                                                                   | #D5DBE3                     | #24344F                     |
| BIT green #28A745 / orange #E8740C: fills and icons only, never text. Radii: card 12, input 10, chips pill. |
| Spacing grid 8, side margins 16. Type: 34/700, 22/600, 17/600, 17, 15, 13, 12 (in rem).                     |

## Status

- **Phase 2 done (v0.3.0, 2026-11-27)**: 40 tools, 8 Library packs, encrypted backups, CI gates deploy.
  Awaiting on-device check. Facts to verify and Phase 3 list: `docs/TODO.md`; plan: `docs/PHASE2.md`.
- Shared hooks: `useParam` (app/params.ts), `useAsync` (app/lookup.ts), `ExportButton`, `ProviderLine`
  /`LookupError`/`Loading` (ui), `showHandoff` (app/handoff.ts), `useLive` (app/useLive.ts).
- Tools have an optional `section` (tab grouping). Storage is at schema v3 (`src/lib/storage.ts`).
- Secrets (passwords, tokens, headers, hash text) are read from `q` once then stripped from the URL.
- Gotchas: worktrees under `.claude/worktrees/` are ignored by git/ESLint/Prettier; WebKit can't be
  downloaded in the cloud sandbox (use `PW_CHROMIUM_PATH`); `npm audit` flags glob/minimatch inside
  workbox-build (build-time only); `packs:oui` behind a proxy needs `NODE_USE_ENV_PROXY=1`.
- Scanner fixtures: `node scripts/gen-barcode-fixtures.mjs` regenerates `e2e/fixtures/*.png`.
