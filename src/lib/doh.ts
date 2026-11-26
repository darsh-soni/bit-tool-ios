import { fetchJson, type FetchOptions, type FetchResult } from './fetcher';
import { parseIPv4, parseIPv6 } from './detect';

export type ResolverId = 'cloudflare' | 'google';

export const RESOLVERS: Record<
  ResolverId,
  { name: string; url: (n: string, t: string) => string; headers?: Record<string, string> }
> = {
  cloudflare: {
    name: 'Cloudflare DNS',
    url: (n, t) => `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(n)}&type=${t}`,
    headers: { accept: 'application/dns-json' },
  },
  google: {
    name: 'Google DNS',
    url: (n, t) => `https://dns.google/resolve?name=${encodeURIComponent(n)}&type=${t}`,
  },
};

export const RR_TYPES = {
  A: 1,
  NS: 2,
  CNAME: 5,
  SOA: 6,
  PTR: 12,
  MX: 15,
  TXT: 16,
  AAAA: 28,
  SRV: 33,
  CAA: 257,
} as const;
export type RRType = keyof typeof RR_TYPES;

const TYPE_NAMES: Record<number, string> = Object.fromEntries(
  Object.entries(RR_TYPES).map(([k, v]) => [v, k]),
);

const RCODES: Record<number, string> = {
  0: 'NOERROR',
  1: 'FORMERR',
  2: 'SERVFAIL',
  3: 'NXDOMAIN',
  4: 'NOTIMP',
  5: 'REFUSED',
};

export interface DohAnswer {
  name: string;
  type: number;
  typeName: string;
  ttl: number;
  data: string;
}

export interface DohResult {
  status: number;
  rcode: string;
  answers: DohAnswer[];
  authority: DohAnswer[];
}

interface RawRecord {
  name?: string;
  type?: number;
  TTL?: number;
  data?: string;
}
interface RawDoh {
  Status?: number;
  Answer?: RawRecord[];
  Authority?: RawRecord[];
}

const mapRecords = (rs: RawRecord[] | undefined): DohAnswer[] =>
  (rs ?? []).map((r) => ({
    name: (r.name ?? '').replace(/\.$/, ''),
    type: r.type ?? 0,
    typeName: TYPE_NAMES[r.type ?? 0] ?? `TYPE${r.type}`,
    ttl: r.TTL ?? 0,
    data: r.data ?? '',
  }));

export function parseDoh(json: unknown): DohResult {
  const j = (json ?? {}) as RawDoh;
  const status = typeof j.Status === 'number' ? j.Status : -1;
  return {
    status,
    rcode: RCODES[status] ?? `RCODE ${status}`,
    answers: mapRecords(j.Answer),
    authority: mapRecords(j.Authority),
  };
}

/** TXT data arrives as one or more quoted strings; join them into the record value. */
export function txtValue(data: string): string {
  const parts = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) =>
    m[1]!.replace(/\\(.)/g, '$1'),
  );
  return parts.length ? parts.join('') : data;
}

/** Reverse-lookup name for an IPv4 or IPv6 address, or null. */
export function reverseName(ip: string): string | null {
  const v4 = parseIPv4(ip);
  if (v4) return `${[...v4].reverse().join('.')}.in-addr.arpa`;
  const v6 = parseIPv6(ip);
  if (v6) {
    const nibbles = v6.map((g) => g.toString(16).padStart(4, '0')).join('');
    return `${nibbles.split('').reverse().join('.')}.ip6.arpa`;
  }
  return null;
}

export async function dohQuery(
  name: string,
  type: RRType,
  resolver: ResolverId = 'cloudflare',
  opts: FetchOptions = {},
): Promise<FetchResult<DohResult>> {
  const r = RESOLVERS[resolver];
  const res = await fetchJson<unknown>(r.name, r.url(name, type), {
    ...opts,
    headers: { ...r.headers, ...opts.headers },
  });
  return { ...res, data: parseDoh(res.data) };
}
