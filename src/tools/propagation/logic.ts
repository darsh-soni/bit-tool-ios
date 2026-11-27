/**
 * DNS propagation: the same question to several public DoH resolvers, compared side by side.
 * Resolver definitions + pure comparison; the view does the fetching (via fetcher.ts).
 */
import { normaliseDomain, normaliseEmail } from '../../lib/detect';
import { txtValue, type DohResult, type RRType } from '../../lib/doh';

export interface PublicResolver {
  id: string;
  name: string;
  url: (name: string, type: string) => string;
  headers?: Record<string, string>;
}

const enc = encodeURIComponent;

/** All speak the JSON DoH dialect (Google's /resolve format). */
export const PUBLIC_RESOLVERS: PublicResolver[] = [
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    url: (n, t) => `https://cloudflare-dns.com/dns-query?name=${enc(n)}&type=${t}`,
    headers: { accept: 'application/dns-json' },
  },
  {
    id: 'google',
    name: 'Google',
    url: (n, t) => `https://dns.google/resolve?name=${enc(n)}&type=${t}`,
  },
  {
    id: 'quad9',
    name: 'Quad9',
    url: (n, t) => `https://dns.quad9.net:5053/dns-query?name=${enc(n)}&type=${t}`,
    headers: { accept: 'application/dns-json' },
  },
  {
    id: 'adguard',
    name: 'AdGuard',
    url: (n, t) => `https://dns.adguard-dns.com/resolve?name=${enc(n)}&type=${t}`,
  },
];

export const PROP_TYPES: RRType[] = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'SRV', 'CAA'];

export function parseType(t: string): RRType {
  const u = t.trim().toUpperCase();
  return (PROP_TYPES as string[]).includes(u) ? (u as RRType) : 'A';
}

/** Domain, host, SRV name or email (uses its domain). */
export function propagationName(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const email = normaliseEmail(s);
  if (email) return email.slice(email.lastIndexOf('@') + 1);
  let host = s;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    try {
      host = new URL(s).hostname;
    } catch {
      return null;
    }
  }
  return normaliseDomain(host);
}

/** Normalise a record value for comparison and display. */
export function normaliseValue(type: RRType, data: string): string {
  if (type === 'TXT') return txtValue(data);
  const v = data
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\.(?=\s|$)/g, '');
  // Host names compare case-insensitively; CAA/TXT values keep their case.
  return type === 'CAA' ? v : v.toLowerCase();
}

export interface ResolverAnswer {
  rcode: string;
  /** Sorted, normalised values of the requested type. */
  values: string[];
  /** Lowest TTL among the matching answers (seconds), if any. */
  ttl?: number;
}

export function answerFor(r: DohResult, type: RRType): ResolverAnswer {
  const matching = r.answers.filter((a) => a.typeName === type);
  const values = [...new Set(matching.map((a) => normaliseValue(type, a.data)))].sort();
  const ttl = matching.length ? Math.min(...matching.map((a) => a.ttl)) : undefined;
  return { rcode: r.rcode, values, ttl };
}

/** Two answers match when rcode and the value set agree (TTLs differ naturally). */
export const answerKey = (a: ResolverAnswer) => `${a.rcode}|${a.values.join('\n')}`;

export type Outcome =
  | { id: string; ok: true; answer: ResolverAnswer; ms: number }
  | { id: string; ok: false; error: string; offline?: boolean };

export interface Consensus {
  /** all-match: every answering resolver agrees; differ: they don't; none: nobody answered. */
  state: 'all-match' | 'differ' | 'none';
  /** Resolvers in the largest agreeing group (empty on a tie). */
  majority: string[];
  /** Answering resolvers outside the majority (the odd ones out). Empty on a tie. */
  odd: string[];
  answered: number;
  failed: number;
}

export function compare(outcomes: Outcome[]): Consensus {
  const ok = outcomes.filter((o): o is Extract<Outcome, { ok: true }> => o.ok);
  const failed = outcomes.length - ok.length;
  if (!ok.length) return { state: 'none', majority: [], odd: [], answered: 0, failed };
  const groups = new Map<string, string[]>();
  for (const o of ok) {
    const k = answerKey(o.answer);
    groups.set(k, [...(groups.get(k) ?? []), o.id]);
  }
  if (groups.size === 1)
    return {
      state: 'all-match',
      majority: ok.map((o) => o.id),
      odd: [],
      answered: ok.length,
      failed,
    };
  const sorted = [...groups.values()].sort((a, b) => b.length - a.length);
  const tie = sorted[0]!.length === sorted[1]!.length;
  if (tie) return { state: 'differ', majority: [], odd: [], answered: ok.length, failed };
  const majority = sorted[0]!;
  return {
    state: 'differ',
    majority,
    odd: ok.map((o) => o.id).filter((id) => !majority.includes(id)),
    answered: ok.length,
    failed,
  };
}

/** Normalise what the user typed as the expected value the same way as the answers. */
export function normaliseExpected(type: RRType, expected: string): string {
  let e = expected.trim();
  if (type === 'TXT' && /^".*"$/.test(e)) e = txtValue(e);
  return normaliseValue(type, e);
}

/**
 * Does an answer contain the expected value? Exact (normalised) match, or for MX/SRV the
 * target host alone (so "mail.example.com" matches "10 mail.example.com").
 */
export function matchesExpected(type: RRType, a: ResolverAnswer, expected: string): boolean {
  const e = normaliseExpected(type, expected);
  if (!e) return false;
  return a.values.some((v) => {
    if (type === 'TXT' || type === 'CAA') return v === e;
    if (v.toLowerCase() === e.toLowerCase()) return true;
    if (type === 'MX' || type === 'SRV') return v.split(' ').at(-1) === e.toLowerCase();
    return false;
  });
}

export function summaryText(c: Consensus, names: (id: string) => string): string {
  if (c.state === 'none') return 'No resolver answered';
  const fail = c.failed ? ` · ${c.failed} failed` : '';
  if (c.state === 'all-match') return `All ${c.answered} resolvers match${fail}`;
  if (!c.odd.length) return `Resolvers differ (no majority)${fail}`;
  return `Differs at ${c.odd.map(names).join(', ')}${fail}`;
}
