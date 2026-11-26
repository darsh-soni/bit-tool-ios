import { normaliseMac } from '../../lib/detect';

export type MacInput =
  { kind: 'mac'; mac: string; hex: string } | { kind: 'oui'; hex: string } | { kind: 'invalid' };

/** A full MAC in any common format, or just an OUI prefix (00:1A:2B, 00-1A-2B, 001A2B). */
export function parseMacInput(input: string): MacInput {
  const s = input.trim();
  if (!s) return { kind: 'invalid' };
  const mac = normaliseMac(s);
  if (mac) return { kind: 'mac', mac, hex: mac.replace(/:/g, '').toUpperCase() };
  if (/^[0-9a-f]{2}([:-]?)[0-9a-f]{2}\1[0-9a-f]{2}$/i.test(s))
    return { kind: 'oui', hex: s.replace(/[:-]/g, '').toUpperCase() };
  return { kind: 'invalid' };
}

export interface MacFormats {
  colon: string;
  dash: string;
  cisco: string;
  bare: string;
}

/** From a normalised aa:bb:cc:dd:ee:ff. */
export function macFormats(mac: string): MacFormats {
  const hex = mac.replace(/:/g, '').toLowerCase();
  const pairs = hex.match(/../g)!;
  return {
    colon: pairs.join(':'),
    dash: pairs.join('-').toUpperCase(),
    cisco: hex.match(/..../g)!.join('.'),
    bare: hex,
  };
}

export interface MacFlags {
  /** U/L bit (0x02 of the first octet): set = locally administered (often randomised). */
  local: boolean;
  /** I/G bit (0x01 of the first octet): set = group / multicast address. */
  multicast: boolean;
  broadcast: boolean;
}

export function macFlags(hex: string): MacFlags {
  const first = parseInt(hex.slice(0, 2), 16);
  return {
    local: (first & 0x02) !== 0,
    multicast: (first & 0x01) !== 0,
    broadcast: /^f{12}$/i.test(hex),
  };
}

/**
 * Parse the OUI pack: "PREFIXHEX\tVendor" per line, "#" comments. Prefixes are 6 (MA-L),
 * 7 (MA-M) or 9 (MA-S) upper-case hex digits.
 */
export function parseOuiPack(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const tab = line.indexOf('\t');
    if (tab < 6) continue;
    const key = line.slice(0, tab).toUpperCase();
    const vendor = line.slice(tab + 1).trim();
    if (/^[0-9A-F]{6}([0-9A-F]|[0-9A-F]{3})?$/.test(key) && vendor) map.set(key, vendor);
  }
  return map;
}

export interface VendorHit {
  vendor: string;
  prefix: string;
  block: 'MA-L' | 'MA-M' | 'MA-S';
}

const BLOCKS = { 9: 'MA-S', 7: 'MA-M', 6: 'MA-L' } as const;

/** Longest prefix wins: 36-bit MA-S, then 28-bit MA-M, then the 24-bit OUI. */
export function lookupVendor(map: Map<string, string>, hex: string): VendorHit | null {
  const h = hex.toUpperCase();
  for (const len of [9, 7, 6] as const) {
    if (h.length < len) continue;
    const prefix = h.slice(0, len);
    const vendor = map.get(prefix);
    if (vendor) return { vendor, prefix, block: BLOCKS[len] };
  }
  return null;
}

/** "70B3D522A" → "70:B3:D5:22:A" for display. */
export function formatPrefix(prefix: string): string {
  return (prefix.match(/.{1,2}/g) ?? []).join(':');
}
