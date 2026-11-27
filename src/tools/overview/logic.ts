/**
 * Domain overview: one domain → key DNS, mail health summary, registration, Microsoft tenant.
 * Pure helpers; the DNS queries go through an injected `Query` so everything here is testable.
 * Mail grading reuses the Mail & M365 health tool's graders unchanged.
 */
import { txtValue, type DohResult, type RRType } from '../../lib/doh';
import {
  CNAME_SPECS,
  countSpfLookups,
  gradeAll,
  isSpf,
  mailDomain,
  type Check,
  type MailAnswers,
} from '../mail/logic';

export type Query = (name: string, type: RRType) => Promise<DohResult>;

/** Accept a domain or an email address. */
export const overviewDomain = (input: string): string | null => mailDomain(input);

/** Share identical queries between the DNS card and the mail checks within one run. */
export function memoQuery(q: Query): Query {
  const cache = new Map<string, Promise<DohResult>>();
  return (name, type) => {
    const key = `${name.toLowerCase()}|${type}`;
    let p = cache.get(key);
    if (!p) {
      p = q(name, type);
      cache.set(key, p);
    }
    return p;
  };
}

const stripDot = (s: string) => s.replace(/\.$/, '');

/** Values of the answers that match the type (TXT joined, trailing dots removed). */
export function valuesOf(r: DohResult, type: RRType): string[] {
  return r.answers
    .filter((a) => a.typeName === type)
    .map((a) => (type === 'TXT' ? txtValue(a.data) : stripDot(a.data.trim())));
}

export interface DnsSummary {
  rcode: string;
  a: string[];
  aaaa: string[];
  /** "10 mail.example.com", sorted by preference. */
  mx: string[];
  ns: string[];
  txt: string[];
}

export async function dnsSummary(domain: string, q: Query): Promise<DnsSummary> {
  const [a, aaaa, mx, ns, txt] = await Promise.all([
    q(domain, 'A'),
    q(domain, 'AAAA'),
    q(domain, 'MX'),
    q(domain, 'NS'),
    q(domain, 'TXT'),
  ]);
  const pref = (s: string) => Number(s.split(/\s+/)[0]) || 0;
  return {
    rcode: a.rcode,
    a: valuesOf(a, 'A'),
    aaaa: valuesOf(aaaa, 'AAAA'),
    mx: valuesOf(mx, 'MX').sort((x, y) => pref(x) - pref(y)),
    ns: valuesOf(ns, 'NS')
      .map((s) => s.toLowerCase())
      .sort(),
    txt: valuesOf(txt, 'TXT'),
  };
}

/** Same queries as the Mail & M365 health tool, graded by its graders. */
export async function mailChecks(domain: string, q: Query): Promise<Check[]> {
  const [mx, txt, dmarc, s1, s2, ...cn] = await Promise.all([
    q(domain, 'MX'),
    q(domain, 'TXT'),
    q(`_dmarc.${domain}`, 'TXT'),
    q(`selector1._domainkey.${domain}`, 'CNAME'),
    q(`selector2._domainkey.${domain}`, 'CNAME'),
    ...CNAME_SPECS.map((s) => q(`${s.label}.${domain}`, 'CNAME')),
  ]);
  const raw = (r: DohResult, type: RRType) =>
    r.answers
      .filter((a) => a.typeName === type)
      .map((a) => (type === 'TXT' ? txtValue(a.data) : a.data));
  const answers: MailAnswers = {
    mxRcode: mx.rcode,
    mx: raw(mx, 'MX'),
    rootTxt: raw(txt, 'TXT'),
    dmarcTxt: raw(dmarc, 'TXT'),
    selector1: raw(s1, 'CNAME'),
    selector2: raw(s2, 'CNAME'),
    cnames: Object.fromEntries(CNAME_SPECS.map((s, i) => [s.id, raw(cn[i]!, 'CNAME')])),
  };
  const spf = answers.rootTxt.some(isSpf)
    ? await countSpfLookups(domain, async (name) =>
        name === domain ? answers.rootTxt : raw(await q(name, 'TXT'), 'TXT'),
      )
    : null;
  return gradeAll(domain, answers, spf);
}

/** The most important problem: first Fail, else first Warn. */
export function topIssue(checks: Check[]): Check | undefined {
  return checks.find((c) => c.status === 'fail') ?? checks.find((c) => c.status === 'warn');
}

/** Try candidates in order (www.shop.example.com → shop.example.com → example.com). */
export async function firstFound<T>(
  candidates: string[],
  fn: (c: string) => Promise<T>,
  isNotFound: (e: unknown) => boolean,
): Promise<{ name: string; data: T }> {
  let last: unknown = new Error('Nothing to look up.');
  for (const c of candidates) {
    try {
      return { name: c, data: await fn(c) };
    } catch (e) {
      if (!isNotFound(e)) throw e;
      last = e;
    }
  }
  throw last;
}

/** Deep links into the full tools, prefilled. */
export function toolLinks(domain: string) {
  const d = encodeURIComponent(domain);
  return {
    dns: `#/dns?d=${d}&t=ALL`,
    mail: `#/mail?d=${d}`,
    whois: `#/whois?q=${d}`,
    tenant: `#/tenant?d=${d}`,
  };
}

/** "1 · 192.0.2.1" style short list: first values, then "+N more". */
export function shortList(values: string[], max = 2): string {
  if (!values.length) return 'None';
  const head = values.slice(0, max).join(', ');
  return values.length > max ? `${head} +${values.length - max} more` : head;
}
