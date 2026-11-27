/** IPv6 helper: forms, address types, reverse names, EUI-64 and ULA. Pure (randomness injected). */
import { formatIPv6, normaliseMac, parseIPv6 } from '../../lib/detect';

export type Groups = number[];

const ALL = (1n << 128n) - 1n;
export const toBig = (g: Groups) => g.reduce((acc, x) => (acc << 16n) | BigInt(x), 0n);
export const fromBig = (n: bigint): Groups =>
  Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(16 * (7 - i))) & 0xffffn));
const maskOf = (p: number) => (p === 0 ? 0n : (ALL << BigInt(128 - p)) & ALL);

export interface Parsed6 {
  groups: Groups;
  prefix: number | null;
  zone: string | null;
}

/** "2001:db8::1", "2001:db8::/48", "[fe80::1%en0]", "fe80::1%en0/64". */
export function parse6(input: string): Parsed6 | null {
  let s = input.trim();
  if (!s) return null;
  let prefix: number | null = null;
  const slash = s.lastIndexOf('/');
  if (slash !== -1) {
    const p = s.slice(slash + 1).trim();
    if (!/^\d{1,3}$/.test(p) || Number(p) > 128) return null;
    prefix = Number(p);
    s = s.slice(0, slash).trim();
  }
  if (s.startsWith('[') && s.endsWith(']')) s = s.slice(1, -1);
  const pct = s.indexOf('%');
  const zone = pct === -1 ? null : s.slice(pct + 1) || null;
  const groups = parseIPv6(s);
  if (!groups) return null;
  return { groups, prefix, zone };
}

/** Full form: eight groups of four hex digits. */
export const expand = (g: Groups) => g.map((x) => x.toString(16).padStart(4, '0')).join(':');

const v4 = (hi: number, lo: number) => [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');

/** RFC 5952 canonical text. IPv4-mapped addresses keep the dotted tail (RFC 5952 §5). */
export function compress(g: Groups): string {
  if (isMapped(g)) return `::ffff:${v4(g[6]!, g[7]!)}`;
  return formatIPv6(g);
}

const isMapped = (g: Groups) => g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff;

const inPrefix = (g: Groups, net: string, p: number) =>
  (toBig(g) & maskOf(p)) === (toBig(parseIPv6(net)!) & maskOf(p));

export const MULTICAST_SCOPES: Record<number, string> = {
  0x1: 'interface-local',
  0x2: 'link-local',
  0x3: 'realm-local',
  0x4: 'admin-local',
  0x5: 'site-local',
  0x8: 'organization-local',
  0xe: 'global',
};

const WELL_KNOWN_MULTICAST: Record<string, string> = {
  'ff02::1': 'all nodes',
  'ff02::2': 'all routers',
  'ff02::5': 'OSPFv3 routers',
  'ff02::6': 'OSPFv3 designated routers',
  'ff02::9': 'RIPng routers',
  'ff02::a': 'EIGRP routers',
  'ff02::d': 'PIM routers',
  'ff02::16': 'MLDv2 reports',
  'ff02::fb': 'mDNS',
  'ff02::1:2': 'DHCPv6 relay agents and servers',
  'ff05::1:3': 'DHCPv6 servers',
  'ff01::1': 'all nodes (interface-local)',
  'ff05::2': 'all routers (site-local)',
};

export interface TypeInfo {
  /** Short type name, e.g. "Global unicast". */
  type: string;
  /** Block it belongs to, e.g. "2000::/3". */
  block: string;
  /** One plain-English line. */
  note: string;
  /** Embedded IPv4 or other decoded facts. */
  extra: [string, string][];
}

export function classify(g: Groups): TypeInfo {
  const b = toBig(g);
  const extra: [string, string][] = [];
  if (b === 0n)
    return {
      type: 'Unspecified',
      block: '::/128',
      note: 'No address: used as a source before an address is assigned.',
      extra,
    };
  if (b === 1n)
    return { type: 'Loopback', block: '::1/128', note: 'This device (like 127.0.0.1).', extra };
  if (isMapped(g)) {
    extra.push(['IPv4 address', v4(g[6]!, g[7]!)]);
    return {
      type: 'IPv4-mapped',
      block: '::ffff:0:0/96',
      note: 'An IPv4 address seen through an IPv6 socket. Not routed on the wire.',
      extra,
    };
  }
  if (inPrefix(g, '64:ff9b::', 96)) {
    extra.push(['IPv4 address', v4(g[6]!, g[7]!)]);
    return {
      type: 'NAT64 (well-known prefix)',
      block: '64:ff9b::/96',
      note: 'IPv4 address translated by a NAT64 gateway (RFC 6052).',
      extra,
    };
  }
  if (inPrefix(g, '2001:db8::', 32))
    return {
      type: 'Documentation',
      block: '2001:db8::/32',
      note: 'Reserved for examples and documentation (RFC 3849). Never routed.',
      extra,
    };
  if (inPrefix(g, '2001::', 32)) {
    const port = ~g[5]! & 0xffff;
    extra.push(
      ['Teredo server', v4(g[2]!, g[3]!)],
      ['Client public IPv4', v4(~g[6]! & 0xffff, ~g[7]! & 0xffff)],
      ['Client UDP port', String(port)],
      ['Flags', `0x${g[4]!.toString(16).padStart(4, '0')}${g[4]! & 0x8000 ? ' (cone NAT)' : ''}`],
    );
    return {
      type: 'Teredo',
      block: '2001::/32',
      note: 'IPv6 tunnelled over UDP/IPv4 through NAT (RFC 4380). Mostly retired.',
      extra,
    };
  }
  if (inPrefix(g, '2002::', 16)) {
    extra.push(['Embedded IPv4', v4(g[1]!, g[2]!)]);
    return {
      type: '6to4',
      block: '2002::/16',
      note: 'IPv6 over IPv4 using the site’s public IPv4 address (RFC 3056). Deprecated.',
      extra,
    };
  }
  if (inPrefix(g, 'fc00::', 7)) {
    const local = (g[0]! & 0x0100) !== 0;
    if (local)
      extra.push([
        'Global ID',
        [
          (g[0]! & 0xff).toString(16).padStart(2, '0'),
          g[1]!.toString(16).padStart(4, '0'),
          g[2]!.toString(16).padStart(4, '0'),
        ].join(''),
      ]);
    return {
      type: 'Unique local (ULA)',
      block: 'fc00::/7',
      note: local
        ? 'Private addressing inside a site or between sites, like RFC 1918 (RFC 4193). Not routed on the internet.'
        : 'fc00::/8 half of the ULA range: reserved, not for use. Use fd00::/8.',
      extra,
    };
  }
  if (inPrefix(g, 'fe80::', 10))
    return {
      type: 'Link-local',
      block: 'fe80::/10',
      note: 'Valid only on one link; every IPv6 interface has one. Needs a zone (%en0) when used.',
      extra,
    };
  if (inPrefix(g, 'fec0::', 10))
    return {
      type: 'Site-local (deprecated)',
      block: 'fec0::/10',
      note: 'Deprecated by RFC 3879. Use unique local (fd00::/8) instead.',
      extra,
    };
  if (inPrefix(g, 'ff00::', 8)) {
    const flags = (g[0]! >> 4) & 0xf;
    const scope = g[0]! & 0xf;
    extra.push(['Scope', MULTICAST_SCOPES[scope] ?? `reserved (${scope.toString(16)})`]);
    extra.push(['Flags', flags & 0x1 ? 'transient (T=1)' : 'well-known (T=0)']);
    const known = WELL_KNOWN_MULTICAST[formatIPv6(g)];
    if (known) extra.push(['Group', known]);
    if (inPrefix(g, 'ff02::1:ff00:0', 104))
      extra.push([
        'Group',
        `solicited-node for addresses ending ${(g[6]! & 0xff).toString(16).padStart(2, '0')}:${g[7]!.toString(16).padStart(4, '0')}`,
      ]);
    return {
      type: `Multicast (${MULTICAST_SCOPES[scope] ?? 'reserved scope'})`,
      block: 'ff00::/8',
      note: 'One-to-many. IPv6 has no broadcast; multicast replaces it.',
      extra,
    };
  }
  if (inPrefix(g, '2000::', 3))
    return {
      type: 'Global unicast',
      block: '2000::/3',
      note: 'Public, internet-routable address.',
      extra,
    };
  return {
    type: 'Reserved',
    block: '',
    note: 'Not in a block assigned for general use.',
    extra,
  };
}

/** ip6.arpa name for an address, or for a prefix's zone when the prefix is a multiple of 4. */
export function reverseName(g: Groups, prefix?: number | null): string {
  const nibbles = expand(g).replace(/:/g, '').split('');
  const n = prefix === null || prefix === undefined ? 32 : Math.floor(prefix / 4);
  return [...nibbles.slice(0, n).reverse(), 'ip6.arpa'].join('.');
}

export const groupBinary = (x: number) => x.toString(2).padStart(16, '0');

/** Interface ID (last 64 bits) and, if it looks like EUI-64 (ff:fe in the middle), the MAC. */
export function interfaceId(g: Groups): { iid: string; mac: string | null } {
  const iid = g
    .slice(4)
    .map((x) => x.toString(16))
    .join(':');
  const eui = (g[5]! & 0xff) === 0xff && g[6]! >> 8 === 0xfe;
  if (!eui) return { iid, mac: null };
  const bytes = [g[4]! >> 8, g[4]! & 255, g[5]! >> 8, g[6]! & 255, g[7]! >> 8, g[7]! & 255];
  bytes[0] = bytes[0]! ^ 0x02;
  return { iid, mac: bytes.map((x) => x.toString(16).padStart(2, '0')).join(':') };
}

export interface Prefix6 {
  network: string;
  first: string;
  last: string;
  size: string;
  cidr: string;
}

export function prefixInfo(g: Groups, p: number): Prefix6 {
  const b = toBig(g);
  const net = b & maskOf(p);
  const last = net | (~maskOf(p) & ALL);
  const bits = 128 - p;
  const total = 1n << BigInt(bits);
  return {
    network: formatIPv6(fromBig(net)),
    first: formatIPv6(fromBig(net)),
    last: formatIPv6(fromBig(last)),
    size: bits <= 20 ? total.toLocaleString('en-CA') : `2^${bits}`,
    cidr: `${formatIPv6(fromBig(net))}/${p}`,
  };
}

// ---------- EUI-64 ----------

export interface Eui64 {
  mac: string;
  /** Interface ID, e.g. "3656:78ff:fe9a:bcde". */
  iid: string;
  address: string | null;
  prefixWarning?: string;
}

/** Modified EUI-64 (RFC 4291 App. A): flip the U/L bit, insert ff:fe in the middle. */
export function eui64(macInput: string, prefixInput = 'fe80::/64'): Eui64 | null {
  const mac = normaliseMac(macInput);
  if (!mac) return null;
  const b = mac.split(':').map((h) => parseInt(h, 16));
  b[0] = b[0]! ^ 0x02;
  const iidGroups = [
    (b[0] << 8) | b[1]!,
    (b[2]! << 8) | 0xff,
    (0xfe << 8) | b[3]!,
    (b[4]! << 8) | b[5]!,
  ];
  const iid = iidGroups.map((x) => x.toString(16)).join(':');
  const p = parse6(prefixInput.includes('/') ? prefixInput : `${prefixInput}/64`);
  if (!p) return { mac, iid, address: null };
  const pl = p.prefix ?? 64;
  const groups = [...p.groups.slice(0, 4), ...iidGroups];
  // Keep only the prefix bits from the given network.
  const net = toBig(p.groups) & maskOf(Math.min(pl, 64));
  const full = net | (toBig(groups) & ((1n << 64n) - 1n));
  return {
    mac,
    iid,
    address: formatIPv6(fromBig(full)),
    prefixWarning:
      pl > 64
        ? `EUI-64 needs a /64 or shorter; only the first 64 bits of the /${pl} were used.`
        : pl < 64
          ? `SLAAC and EUI-64 use a /64; the /${pl} was padded with zeros to 64 bits.`
          : undefined,
  };
}

// ---------- ULA (RFC 4193) ----------

export interface Ula {
  globalId: string;
  prefix: string;
  subnets: string[];
}

/** Build a ULA /48 from a 40-bit global ID (10 hex digits). */
export function ulaFromGlobalId(globalId: string, count = 4): Ula | null {
  if (!/^[0-9a-f]{10}$/i.test(globalId)) return null;
  const id = globalId.toLowerCase();
  const g0 = 0xfd00 | parseInt(id.slice(0, 2), 16);
  const g1 = parseInt(id.slice(2, 6), 16);
  const g2 = parseInt(id.slice(6, 10), 16);
  const base = (s: number) => formatIPv6([g0, g1, g2, s, 0, 0, 0, 0]);
  return {
    globalId: id,
    prefix: `${base(0)}/48`,
    subnets: Array.from({ length: count }, (_, i) => `${base(i)}/64`),
  };
}

/** Random 40-bit global ID; pass crypto.getRandomValues-style filler. */
export function randomGlobalId(fill: (a: Uint8Array<ArrayBuffer>) => unknown): string {
  const a = new Uint8Array(5);
  fill(a);
  return Array.from(a, (x) => x.toString(16).padStart(2, '0')).join('');
}
