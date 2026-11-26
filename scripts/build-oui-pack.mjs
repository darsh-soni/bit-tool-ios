#!/usr/bin/env node
/**
 * Build the offline MAC vendor pack: public/packs/oui.pack.gz
 *
 * Format (after gunzip): UTF-8 text, one assignment per line, sorted by prefix:
 *   PREFIXHEX<TAB>Vendor
 * PREFIXHEX is 6 (MA-L / OUI), 7 (MA-M) or 9 (MA-S) upper-case hex digits; the longest
 * matching prefix wins. Lines starting with "#" are comments (source, date, counts).
 *
 * Sources, tried in order (the first that works wins):
 *   1. IEEE registry CSVs (MA-L required, MA-M and MA-S optional)
 *   2. Wireshark's generated manuf-data.c (built from the same IEEE CSVs)
 *   3. The `oui-data` npm package (installed as a dev dependency)
 *
 * Usage: npm run packs:oui
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';

const OUT = new URL('../public/packs/oui.pack.gz', import.meta.url);
const TIMEOUT_MS = 30_000;

const IEEE = {
  'MA-L': 'https://standards-oui.ieee.org/oui/oui.csv',
  'MA-M': 'https://standards-oui.ieee.org/oui28/mam.csv',
  'MA-S': 'https://standards-oui.ieee.org/oui36/oui36.csv',
};
const WIRESHARK = 'https://raw.githubusercontent.com/wireshark/wireshark/master/epan/manuf-data.c';

async function get(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'user-agent': 'oui-pack-builder' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Minimal RFC 4180 CSV parser (quoted fields, doubled quotes, newlines in quotes). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const clean = (s) =>
  String(s ?? '')
    .split('\n')[0]
    .replace(/[\t\r]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

async function fromIeee() {
  const entries = new Map();
  const counts = {};
  for (const [registry, url] of Object.entries(IEEE)) {
    let text;
    try {
      text = await get(url);
    } catch (e) {
      if (registry === 'MA-L') throw e;
      console.warn(`  ${registry}: skipped (${e.message})`);
      continue;
    }
    let n = 0;
    for (const [, assignment, org] of parseCsv(text).slice(1)) {
      const hex = String(assignment ?? '').toUpperCase();
      if (!/^[0-9A-F]{6}([0-9A-F]|[0-9A-F]{3})?$/.test(hex) || !clean(org)) continue;
      entries.set(hex, clean(org));
      n++;
    }
    counts[registry] = n;
  }
  return { source: 'IEEE registry CSVs', entries, counts };
}

async function fromWireshark() {
  const text = await get(WIRESHARK);
  const entries = new Map();
  const counts = { 'MA-L': 0, 'MA-M': 0, 'MA-S': 0 };
  const re =
    /\{\s*\{\s*((?:0x[0-9A-Fa-f]{2}\s*,?\s*){3,5})\}\s*,\s*"(?:[^"\\]|\\.)*"\s*,\s*"((?:[^"\\]|\\.)*)"\s*\}/g;
  for (const m of text.matchAll(re)) {
    const bytes = m[1].match(/0x[0-9A-Fa-f]{2}/g).map((b) => b.slice(2).toUpperCase());
    const name = clean(m[2].replace(/\\(.)/g, '$1'));
    if (!name) continue;
    let hex;
    if (bytes.length === 3) {
      hex = bytes.join('');
      counts['MA-L']++;
    } else if (bytes.length === 4) {
      hex = bytes.slice(0, 3).join('') + bytes[3][0];
      counts['MA-M']++;
    } else {
      hex = bytes.slice(0, 4).join('') + bytes[4][0];
      counts['MA-S']++;
    }
    entries.set(hex, name);
  }
  if (counts['MA-L'] < 10_000) throw new Error(`only ${counts['MA-L']} MA-L entries parsed`);
  return { source: 'Wireshark manuf-data.c (from IEEE)', entries, counts };
}

function fromOuiData() {
  const require = createRequire(import.meta.url);
  const path = require.resolve('oui-data');
  const json = JSON.parse(readFileSync(path, 'utf8'));
  const entries = new Map();
  const counts = { 'MA-L': 0, 'MA-M': 0, 'MA-S': 0 };
  for (const [k, v] of Object.entries(json)) {
    const hex = k.toUpperCase();
    const name = clean(v);
    if (!/^[0-9A-F]{6}([0-9A-F]|[0-9A-F]{3})?$/.test(hex) || !name) continue;
    entries.set(hex, name);
    counts[hex.length === 6 ? 'MA-L' : hex.length === 7 ? 'MA-M' : 'MA-S']++;
  }
  return { source: 'oui-data npm package (from IEEE)', entries, counts };
}

async function build() {
  const attempts = [
    ['IEEE', fromIeee],
    ['Wireshark', fromWireshark],
    ['oui-data', fromOuiData],
  ];
  for (const [name, fn] of attempts) {
    try {
      console.log(`Trying ${name}…`);
      return await fn();
    } catch (e) {
      console.warn(`  ${name} failed: ${e.message}`);
    }
  }
  throw new Error('No OUI source worked.');
}

const { source, entries, counts } = await build();
const lines = [...entries]
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([k, v]) => `${k}\t${v}`);
const header = [
  `# MAC vendor pack. Source: ${source}. Built ${new Date().toISOString().slice(0, 10)}.`,
  `# ${lines.length} prefixes (MA-L ${counts['MA-L'] ?? 0}, MA-M ${counts['MA-M'] ?? 0}, MA-S ${counts['MA-S'] ?? 0})`,
];
const text = `${[...header, ...lines].join('\n')}\n`;
const gz = gzipSync(Buffer.from(text, 'utf8'), { level: 9 });
mkdirSync(new URL('.', OUT), { recursive: true });
writeFileSync(OUT, gz);
console.log(`Source: ${source}`);
console.log(`Counts: ${JSON.stringify(counts)} → ${lines.length} prefixes`);
console.log(
  `Wrote public/packs/oui.pack.gz: ${(gz.length / 1024).toFixed(0)} KB (${(text.length / 1024).toFixed(0)} KB raw)`,
);
