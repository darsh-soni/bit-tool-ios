import { isIPv4, isIPv6, normaliseDomain, normaliseEmail } from '../../lib/detect';
import { reverseName, txtValue, type DohAnswer, type RRType } from '../../lib/doh';

export const TYPES: RRType[] = [
  'A',
  'AAAA',
  'CNAME',
  'MX',
  'TXT',
  'NS',
  'SOA',
  'SRV',
  'CAA',
  'PTR',
];
/** Types fetched by "All". */
export const ALL_TYPES: RRType[] = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'CAA'];

export interface Query {
  name: string;
  type: RRType;
}

export type Target =
  | { kind: 'ip'; ip: string; queries: Query[] }
  | { kind: 'name'; name: string; queries: Query[] }
  | { kind: 'invalid' };

/** Work out what to ask for. IPs always get a PTR lookup; emails use their domain. */
export function planQueries(input: string, type: RRType | 'ALL'): Target {
  const s = input.trim();
  if (!s) return { kind: 'invalid' };
  if (isIPv4(s) || isIPv6(s)) {
    return { kind: 'ip', ip: s, queries: [{ name: reverseName(s)!, type: 'PTR' }] };
  }
  const email = normaliseEmail(s);
  let name = email ? email.slice(email.lastIndexOf('@') + 1) : normaliseDomain(s);
  // Allow SRV-style names such as _sip._tls.example.com (already accepted) and bare reverse names.
  if (!name && /\.arpa\.?$/i.test(s)) name = s.toLowerCase().replace(/\.$/, '');
  if (!name) return { kind: 'invalid' };
  const types = type === 'ALL' ? ALL_TYPES : [type];
  return { kind: 'name', name, queries: types.map((t) => ({ name, type: t })) };
}

/** Human-readable record value (TXT strings joined, trailing dots removed). */
export function displayValue(a: DohAnswer): string {
  if (a.typeName === 'TXT') return txtValue(a.data);
  if (a.typeName === 'CAA') {
    // 0 issue "letsencrypt.org"
    return a.data.replace(/\s+/g, ' ');
  }
  return a.data.replace(/\.(?=\s|$)/g, '');
}

/** Sort: MX and SRV by priority, otherwise keep resolver order. */
export function sortAnswers(answers: DohAnswer[]): DohAnswer[] {
  const prio = (a: DohAnswer) => {
    if (a.typeName === 'MX' || a.typeName === 'SRV') return Number(a.data.split(/\s+/)[0]) || 0;
    return 0;
  };
  return [...answers].sort((x, y) => (x.typeName === y.typeName ? prio(x) - prio(y) : 0));
}

export function formatTtl(s: number): string {
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ''}`;
  if (s < 86400)
    return `${Math.floor(s / 3600)}h${s % 3600 >= 60 ? ` ${Math.floor((s % 3600) / 60)}m` : ''}`;
  return `${Math.floor(s / 86400)}d${s % 86400 >= 3600 ? ` ${Math.floor((s % 86400) / 3600)}h` : ''}`;
}
