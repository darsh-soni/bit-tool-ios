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

## Phase 2 (remaining, not started)

DNS propagation, reachability/allowlist test, speed test, VLSM planner, IPv6 helper, RAID and
PoE budget calculators, JSON/text tools, site checklists, photo markup, client quick cards, vendor
status board, on-call log, encrypted backups, more Library packs.
