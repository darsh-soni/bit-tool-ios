# TODO

## Milestone 1 (Phase 0) — done

Shell, PWA, Settings, Diagnostics, scanner spike, CI/deploy, README. Deployed 2026-11-26.

## Phase 1 — done (v0.2.0, 2026-11-27), awaiting on-device check

- [x] Shared infra: storage v2 tables, useParam, useAsync, ExportButton, live states, Show handoff
- [x] Network: myip, dns, mail, whois, subnet, mac (+ OUI pack via `npm run packs:oui`)
- [x] Field: scan (production), serials, wifiqr, show, timer
- [x] Toolbox: password, passphrase (EFF list), encode, time, guid, bytes
- [x] Home: links, templates, phone, Quick links on Home; ITGlue note exporter (export sheet)
- [x] Library v1: ports, Windows, M365/Entra, cabling & Wi-Fi; page viewer; search to sections
- [x] Pulled forward from Phase 2: jwt, hash, headers (email header analyzer), tenant
- [x] Shell polish: inset separators, Back restores scroll, tab re-tap, offline pill, erase all data
- [ ] User: on-device checklist for v0.2.0; confirm grading choices in Mail & M365 health

## Facts to verify

Checked 2026-11-27 (web-search summaries of Microsoft Learn, FOA, Siemon, ISED secondary sources) and
fixed: DKIM `-v1.dkim.mail.microsoft` format, `*.mx.microsoft` MX, Entra symbol set, SCL values
(incl. 7), Teams ports, Event IDs 19/20/11724, Get-MessageTraceV2, licence SKUs, fibre colours
(OM2 grey, OM5 lime), CMR has no FT equivalent, Canada 5 GHz 120–128 now allowed (RSS-247 Issue 4),
WIFI: generator never adds quotes.

Still open (need learn.microsoft.com access or a device):

- Tenant: region codes AS/OC/SA/AF/USGov and sub-scopes DOD/DODCON (`src/tools/tenant/logic.ts`)
- Headers: some SFV value wording (`src/tools/headers/logic.ts`)
- Wi-Fi QR: does `window.print()` work in Home Screen mode (device test)
- Reachability host lists: Datto RMM (Concord only, unofficial source), Addigy specific hosts,
  INKY (no published list) — labelled unconfirmed in the UI (`src/tools/reach/logic.ts`)
- Vendor status: Kaseya/Datto, Addigy, Zoom URLs and whether they're Statuspage (`src/tools/status/logic.ts`)
- PoE device-side wattages (`src/tools/poe/logic.ts`)
- Library: macOS settings names (13 vs 15), `softwareupdate -ia` secure-token note, NDR 5.7.134 and
  5.7.124, Windows ignoring DHCP option 119, Opus bandwidth, PowerShell 7 redirect flags

## Phase 2 — done (v0.3.0, 2026-11-27), awaiting on-device check

- [x] Foundations: CI gates deploy (WebKit + Chromium e2e), encrypted backups, tab sections,
      Recently used, Diagnostics probes for new services, storage v3, verify-list fixes
- [x] Network: overview, propagation, reach, certs, speed, vlsm, ipv6, status
- [x] Calculators and text: raid, poe, text
- [x] Field/workflow: checklists, markup, clients, oncall
- [x] Library: macOS, Email codes, DHCP and VoIP, HTTP
- [ ] User: Diagnostics on the iPhone (Quad9, AdGuard, crt.sh, status feeds, speed test), confirm
      Datto RMM platform, vendor list for status board

## Phase 3 (from the brief, not started)

Patch panel and port map, bubble level and compass, UPS runtime, cron and regex helpers, team notes
in the Library, a full accessibility pass.
