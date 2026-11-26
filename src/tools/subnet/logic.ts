/** IPv4 (and basic IPv6) subnet maths. Pure; exhaustively tested. */
import { formatIPv6, maskToPrefix, parseIPv4, parseIPv6 } from '../../lib/detect';

export const ipToInt = (o: number[]) =>
  ((o[0]! << 24) | (o[1]! << 16) | (o[2]! << 8) | o[3]!) >>> 0;
export const intToIp = (n: number) =>
  [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
export const prefixToMaskInt = (p: number) => (p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0);
export const prefixToMask = (p: number) => intToIp(prefixToMaskInt(p));
export const prefixToWildcard = (p: number) => intToIp(~prefixToMaskInt(p) >>> 0);

/** Accept "/24", "24", a dotted mask "255.255.255.0" or a wildcard "0.0.0.255". */
export function parsePrefix(input: string): number | null {
  const s = input.trim().replace(/^\//, '');
  if (/^\d{1,2}$/.test(s)) {
    const n = Number(s);
    return n <= 32 ? n : null;
  }
  const mask = maskToPrefix(s);
  if (mask !== null) return mask;
  const o = parseIPv4(s);
  if (!o) return null;
  // Wildcard: invert and try again.
  return maskToPrefix(intToIp(~ipToInt(o) >>> 0));
}

export type AddressKind =
  | 'Private (RFC 1918)'
  | 'Shared / CGNAT (RFC 6598)'
  | 'Loopback'
  | 'Link-local (APIPA)'
  | 'Multicast'
  | 'Documentation'
  | 'Reserved'
  | 'This network'
  | 'Broadcast'
  | 'Public';

const RANGES: [string, number, AddressKind][] = [
  ['0.0.0.0', 8, 'This network'],
  ['10.0.0.0', 8, 'Private (RFC 1918)'],
  ['100.64.0.0', 10, 'Shared / CGNAT (RFC 6598)'],
  ['127.0.0.0', 8, 'Loopback'],
  ['169.254.0.0', 16, 'Link-local (APIPA)'],
  ['172.16.0.0', 12, 'Private (RFC 1918)'],
  ['192.0.2.0', 24, 'Documentation'],
  ['192.168.0.0', 16, 'Private (RFC 1918)'],
  ['198.51.100.0', 24, 'Documentation'],
  ['203.0.113.0', 24, 'Documentation'],
  ['224.0.0.0', 4, 'Multicast'],
  ['255.255.255.255', 32, 'Broadcast'],
  ['240.0.0.0', 4, 'Reserved'],
];

export function addressKind(ip: number): AddressKind {
  for (const [net, p, kind] of RANGES) {
    const m = prefixToMaskInt(p);
    if ((ip & m) >>> 0 === ipToInt(parseIPv4(net)!)) return kind;
  }
  return 'Public';
}

export interface Subnet4 {
  family: 4;
  address: string;
  prefix: number;
  cidr: string;
  mask: string;
  wildcard: string;
  network: string;
  broadcast: string | null;
  firstUsable: string;
  lastUsable: string;
  /** Usable host addresses (RFC 3021: /31 has 2, /32 has 1). */
  usable: number;
  total: number;
  kind: AddressKind;
  note?: string;
}

export function calc4(address: string, prefix: number): Subnet4 | null {
  const o = parseIPv4(address);
  if (!o || prefix < 0 || prefix > 32 || !Number.isInteger(prefix)) return null;
  const ip = ipToInt(o);
  const mask = prefixToMaskInt(prefix);
  const net = (ip & mask) >>> 0;
  const bc = (net | (~mask >>> 0)) >>> 0;
  const total = 2 ** (32 - prefix);
  let first: number;
  let last: number;
  let usable: number;
  let note: string | undefined;
  if (prefix === 32) {
    first = last = net;
    usable = 1;
    note = 'Single host (/32).';
  } else if (prefix === 31) {
    first = net;
    last = bc;
    usable = 2;
    note = 'Point-to-point link (RFC 3021): both addresses are usable, no broadcast.';
  } else {
    first = net + 1;
    last = bc - 1;
    usable = total - 2;
  }
  return {
    family: 4,
    address,
    prefix,
    cidr: `${intToIp(net)}/${prefix}`,
    mask: prefixToMask(prefix),
    wildcard: prefixToWildcard(prefix),
    network: intToIp(net),
    broadcast: prefix >= 31 ? null : intToIp(bc),
    firstUsable: intToIp(first),
    lastUsable: intToIp(last),
    usable,
    total,
    kind: addressKind(ip),
    note,
  };
}

export function contains4(cidrNet: string, prefix: number, ip: string): boolean | null {
  const n = parseIPv4(cidrNet);
  const o = parseIPv4(ip);
  if (!n || !o) return null;
  const m = prefixToMaskInt(prefix);
  return (ipToInt(n) & m) >>> 0 === (ipToInt(o) & m) >>> 0;
}

// ---------- IPv6 ----------

const groupsToBig = (g: number[]) => g.reduce((acc, x) => (acc << 16n) | BigInt(x), 0n);
const bigToGroups = (n: bigint) =>
  Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(16 * (7 - i))) & 0xffffn));
const ALL = (1n << 128n) - 1n;

export interface Subnet6 {
  family: 6;
  address: string;
  prefix: number;
  cidr: string;
  network: string;
  first: string;
  last: string;
  total: bigint;
  /** Human-friendly size, e.g. "2^64" for a /64. */
  size: string;
}

export function calc6(address: string, prefix: number): Subnet6 | null {
  const g = parseIPv6(address);
  if (!g || prefix < 0 || prefix > 128 || !Number.isInteger(prefix)) return null;
  const ip = groupsToBig(g);
  const mask = prefix === 0 ? 0n : (ALL << BigInt(128 - prefix)) & ALL;
  const net = ip & mask;
  const last = net | (~mask & ALL);
  const total = 1n << BigInt(128 - prefix);
  return {
    family: 6,
    address,
    prefix,
    cidr: `${formatIPv6(bigToGroups(net))}/${prefix}`,
    network: formatIPv6(bigToGroups(net)),
    first: formatIPv6(bigToGroups(net)),
    last: formatIPv6(bigToGroups(last)),
    total,
    size: 128 - prefix <= 20 ? total.toLocaleString('en-CA') : `2^${128 - prefix}`,
  };
}

export function contains6(net: string, prefix: number, ip: string): boolean | null {
  const a = parseIPv6(net);
  const b = parseIPv6(ip);
  if (!a || !b) return null;
  const mask = prefix === 0 ? 0n : (ALL << BigInt(128 - prefix)) & ALL;
  return (groupsToBig(a) & mask) === (groupsToBig(b) & mask);
}

// ---------- Input parsing ----------

export interface ParsedInput {
  family: 4 | 6;
  address: string;
  prefix: number | null;
}

/** "10.0.0.5/24", "10.0.0.5 255.255.255.0", "10.0.0.5", "2001:db8::/48". */
export function parseInput(input: string): ParsedInput | null {
  const s = input.trim();
  if (!s) return null;
  const m = /^(\S+?)(?:\s*\/\s*|\s+)(\S+)$/.exec(s);
  const addr = m ? m[1]! : s;
  const pre = m ? m[2]! : null;
  if (parseIPv4(addr)) {
    const p = pre === null ? null : parsePrefix(pre);
    if (pre !== null && p === null) return null;
    return { family: 4, address: addr, prefix: p };
  }
  if (parseIPv6(addr)) {
    if (pre === null) return { family: 6, address: addr, prefix: null };
    if (!/^\d{1,3}$/.test(pre) || Number(pre) > 128) return null;
    return { family: 6, address: addr, prefix: Number(pre) };
  }
  return null;
}

/** Guess a default prefix when only an address is given (classful hint, /64 for IPv6). */
export function defaultPrefix(p: ParsedInput): number {
  if (p.family === 6) return 64;
  const first = Number(p.address.split('.')[0]);
  if (first < 128) return 8;
  if (first < 192) return 16;
  return 24;
}
