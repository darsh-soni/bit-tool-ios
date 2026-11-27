# Phase 2 plan (draft, 2026-11-27)

Status: proposed, waiting for the user's go-ahead. Source list: "Later phases → Phase 2" in
`docs/PLAN.md`. Already shipped early in v0.2.0: Microsoft tenant lookup, hash tool, JWT decoder,
email header analyzer.

## A. Foundations and fixes (first)

1. **CI before deploy.** Today pushes go straight to `main` and the WebKit e2e tests only run on
   pull requests, so they have never run. Run lint, tests and the WebKit + Chromium e2e on every
   push and make the Pages deploy wait for them. Recommended workflow: work branch → pull request
   → merge, so CI gates `main`.
2. **Resolve the verify list** in `docs/TODO.md` (DKIM formats, M365 symbol set, SCL/Forefront
   codes, cloud region codes, 8 Library facts) against vendor docs, and apply the user's answers
   on the two grading choices (Mail & M365 health, Ticket timer rounding).
3. **Diagnostics first for new services.** Add every new endpoint (extra DoH resolvers, speed test
   upload, status pages, certificate logs) to Diagnostics before building on it, so the iPhone
   confirms CORS before a tool depends on it.
4. **Encrypted backups.** AES-GCM with a passphrase via WebCrypto (PBKDF2-SHA-256, high iteration
   count, random salt and IV). Plain JSON stays available; restore detects which.
5. **Shared code.** Move `useLive` to `src/app/`; shared camera sheet; a shared "editable list"
   pattern for links/templates/contacts/cards/checklists.
6. **Navigation at ~45 tools.** Group tab screens into sections (e.g. Network: Lookups,
   Calculators), "Recently used" row on Home, keep initial JS under 100 KB gzip (now 71 KB).

## B. Network

- **Domain overview** (new): one domain → DNS summary, mail health grade, registrar and expiry,
  Microsoft tenant, each linking to the full tool. Good first stop for a new client domain.
- **DNS propagation:** same query against several public DoH resolvers (Cloudflare, Google, Quad9,
  AdGuard, others only if Diagnostics shows CORS works), side by side, with TTLs and a "matches"
  indicator. Limit: resolvers only, not every ISP; say so.
- **Reachability / allowlist test:** timed HTTPS requests to host lists for Microsoft 365, Teams,
  Datto RMM, Addigy and INKY, plus custom lists. Limit: a web app can only test HTTPS (443)
  reachability, not ping, TCP ports or UDP (Teams media); results say exactly that.
- **Speed test:** `@cloudflare/speedtest` (MIT, lazy-loaded), download/upload/latency/jitter,
  per-site history on the device, export as ticket note.
- **VLSM planner:** network + list of host requirements → allocated subnets, built on the subnet
  maths already tested.
- **IPv6 helper:** expand/compress, address type, EUI-64 from MAC, reverse name, ULA generator
  (RFC 4193 random global ID), link-local.
- **Certificate lookup (proposed extra):** certificates issued for a domain from Certificate
  Transparency logs (e.g. crt.sh), with expiry. Only if Diagnostics shows the service allows
  browser requests; a web app can't open a TLS connection to read a live certificate.

## C. Calculators and text

- **RAID and storage:** RAID 0/1/5/6/10/50/60, usable capacity, fault tolerance, TB vs TiB.
- **PoE budget:** switch budget vs devices by class/standard, headroom, per-port limits.
- **JSON and text tools:** format/minify/validate JSON, compare two texts, change case, sort and
  dedupe lines, counts, trim/whitespace cleanup.

## D. Field and workflow (all stored only on the device)

- **Site checklists** with templates (site visit, new workstation, server room, onboarding,
  offboarding), progress, notes, export as ITGlue note.
- **Photo markup:** arrows, boxes, text and blur rectangles on a photo (canvas), export without
  location metadata, share.
- **Client quick cards:** per-client notes (sites, contacts, key systems, quick links). Never
  credentials (product rule); ships empty; suggest encrypted backup.
- **Vendor status board:** public status pages for the tools BIT uses, where the page offers a
  browser-readable feed (e.g. Statuspage JSON). Microsoft 365 service health needs sign-in, so it
  becomes a link instead.
- **On-call incident log:** timestamped entries, severity, notes, handover summary to copy.

## E. Library packs

macOS (Terminal and admin commands, shortcuts), email codes (SMTP replies, Exchange Online NDR
codes), DHCP and VoIP (common options like 43/66/150, SIP response codes), HTTP status codes.

## Suggested order

A → B (Domain overview, propagation, reachability, speed test first) → C → D → E. Each tool:
logic + tests, empty state with sample, offline behaviour, export, deep link, one commit; ship in
batches as v0.3.0, v0.4.0…

## Decisions needed from the user

1. Vendor status board: which vendors?
2. Reachability lists: confirm Datto RMM, Addigy and INKY are the right platforms (public,
   documented hosts only; no client hosts).
3. Client quick cards: which fields are useful?
4. Workflow: switch to pull requests so CI gates `main`?
5. Priority: is the order above right, or should anything jump the queue?
