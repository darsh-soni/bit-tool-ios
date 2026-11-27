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

## Facts to verify (marked `verify` / `<!-- verify -->` in code and Library)

- Mail: Microsoft DKIM CNAME target formats; `*.mx.microsoft` accepted as Exchange Online MX
- Password: M365 preset symbol set `-/()$&@?!`
- Headers: SCL ranges; Forefront SFV/CAT/IPV meanings
- Tenant: region codes (USGov), sub-scope codes (GCC, DOD, DODCON), cloud instance names
- Library: Teams UDP 3478–3481; WindowsUpdateClient 19/20; MsiInstaller 11724; Get-MessageTraceV2;
  O365_BUSINESS_PREMIUM = Business Standard; black connector = OM2; CMG ↔ FT4; Canada 5 GHz
  channels 120–128
- Wi-Fi QR: quoted SSIDs in `WIFI:` strings; window.print() in Home Screen mode

## Phase 2 (remaining, not started)

DNS propagation, reachability/allowlist test, speed test, VLSM planner, IPv6 helper, RAID and
PoE budget calculators, JSON/text tools, site checklists, photo markup, client quick cards, vendor
status board, on-call log, encrypted backups, more Library packs.
