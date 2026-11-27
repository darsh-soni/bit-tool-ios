/**
 * Mail & Microsoft 365 health: pure parsers and graders. The view runs the DNS queries
 * (DoH, in parallel) and feeds the answers in here; nothing in this file touches the network
 * except through the injected resolver.
 */
import { normaliseDomain, normaliseEmail } from '../../lib/detect';

export type Status = 'ok' | 'warn' | 'fail' | 'info';

export interface Check {
  id: string;
  group: 'MX' | 'SPF' | 'DMARC' | 'DKIM' | 'Microsoft 365';
  title: string;
  status: Status;
  summary: string;
  fix?: string;
  /** Record values, each copyable. */
  values: [label: string, value: string][];
}

/** Accept a domain or an email address; returns the domain or null. */
export function mailDomain(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const email = normaliseEmail(s);
  if (email) return email.slice(email.lastIndexOf('@') + 1);
  return normaliseDomain(s.replace(/^@/, ''));
}

/** contoso.co.uk → contoso-co-uk (how Microsoft builds MX and DKIM targets). */
export const dashed = (domain: string) => domain.replace(/\./g, '-');

const stripDot = (s: string) => s.trim().replace(/\.$/, '').toLowerCase();

// ---------------------------------------------------------------- MX

export interface MxRecord {
  pref: number;
  host: string;
}

export function parseMx(data: string): MxRecord | null {
  const m = /^\s*(\d+)\s+(\S+)\s*$/.exec(data);
  if (!m) return null;
  return { pref: Number(m[1]), host: stripDot(m[2]!) };
}

export type Platform = 'm365' | 'filter' | 'google' | 'other' | 'none';

const FILTERS: [name: string, re: RegExp][] = [
  ['Mimecast', /(^|\.)mimecast\.com$/],
  ['Proofpoint', /(^|\.)(pphosted|ppe-hosted)\.com$/],
  ['Barracuda', /(^|\.)barracudanetworks\.com$/],
  ['INKY', /(^|\.)inkyphishfence\.com$/],
  ['Sophos', /(^|\.)sophos\.com$/],
  ['Cisco Secure Email', /(^|\.)iphmx\.com$/],
  ['Trend Micro', /(^|\.)trendmicro\.(com|eu)$|(^|\.)tmes\./],
  ['Hornetsecurity', /(^|\.)hornetsecurity\.com$/],
  ['AppRiver / Zix', /(^|\.)arsmtp\.com$/],
  ['Symantec / Broadcom', /(^|\.)messagelabs\.com$/],
  ['Forcepoint', /(^|\.)mailcontrol\.com$/],
  ['SpamTitan', /(^|\.)spamtitan\.com$/],
  ['Mailprotector', /(^|\.)mailprotector\.net$/],
];

/** Exchange Online inbound. `*.mx.microsoft` is the newer DNSSEC-capable inbound name. */
// Source: Microsoft, "Implementing inbound SMTP DANE with DNSSEC for Exchange Online" (2024):
// <domain-with-dashes>.<id>.mx.microsoft; the classic name never gets DNSSEC.
export const isM365Mx = (host: string) =>
  /\.mail\.protection\.outlook\.com$|\.mx\.microsoft$/.test(host);
const isGoogleMx = (host: string) => /(^|\.)(google|googlemail)\.com$/.test(host);

export function filterName(host: string): string | undefined {
  return FILTERS.find(([, re]) => re.test(host))?.[0];
}

export interface MxSummary {
  platform: Platform;
  filter?: string;
  records: MxRecord[];
}

export function classifyMx(records: MxRecord[]): MxSummary {
  const sorted = [...records].sort((a, b) => a.pref - b.pref);
  const real = sorted.filter((r) => r.host !== '');
  if (!real.length) return { platform: 'none', records: sorted };
  const filter = real.map((r) => filterName(r.host)).find(Boolean);
  if (filter) return { platform: 'filter', filter, records: sorted };
  if (real.some((r) => isM365Mx(r.host))) return { platform: 'm365', records: sorted };
  if (real.every((r) => isGoogleMx(r.host))) return { platform: 'google', records: sorted };
  return { platform: 'other', records: sorted };
}

/** Is Microsoft 365 expected to handle this domain's mail (directly or behind a filter)? */
const expectsM365 = (p: Platform) => p === 'm365' || p === 'filter' || p === 'none';

export function gradeMx(domain: string, rcode: string, mx: MxSummary): Check {
  const values = mx.records.map((r): [string, string] => [`MX ${r.pref}`, r.host || '.']);
  const base = { id: 'mx', group: 'MX' as const, title: 'MX records', values };
  const expected = `${dashed(domain)}.mail.protection.outlook.com`;
  if (rcode === 'NXDOMAIN')
    return {
      ...base,
      status: 'fail',
      summary: `${domain} doesn't exist in DNS.`,
      fix: 'Check the spelling, or that the domain is registered and delegated.',
    };
  if (!mx.records.length)
    return {
      ...base,
      status: 'fail',
      summary: 'No MX records, so the domain can’t receive mail.',
      fix: `Add MX ${expected} (priority 0), copied from M365 admin › Settings › Domains.`,
    };
  if (mx.platform === 'none')
    return {
      ...base,
      status: 'fail',
      summary: 'Null MX: the domain says it accepts no mail.',
      fix: `If it should receive mail, replace it with MX ${expected}.`,
    };
  const real = mx.records.filter((r) => r.host);
  if (mx.platform === 'filter') {
    const behind = real.some((r) => isM365Mx(r.host));
    return {
      ...base,
      status: 'warn',
      summary: `${mx.filter} is in front of ${behind ? 'Microsoft 365 (mixed MX)' : 'the mailbox'}.`,
      fix: `Fine if ${mx.filter} is the filter: restrict Exchange Online inbound to it (connector) and turn on Enhanced Filtering.`,
    };
  }
  if (mx.platform === 'google')
    return {
      ...base,
      status: 'info',
      summary: 'Mail is on Google Workspace, not Microsoft 365.',
      fix: 'Microsoft 365 checks below are informational for this domain.',
    };
  if (mx.platform === 'm365') {
    const others = real.filter((r) => !isM365Mx(r.host));
    if (others.length)
      return {
        ...base,
        status: 'warn',
        summary: `Exchange Online plus ${others.map((r) => r.host).join(', ')}.`,
        fix: 'Remove old MX records so all mail goes to Exchange Online.',
      };
    return { ...base, status: 'ok', summary: 'Points to Exchange Online.' };
  }
  return {
    ...base,
    status: 'warn',
    summary: `Doesn't point to Microsoft 365 (${real[0]!.host}).`,
    fix: `If mail should be in M365, set MX to ${expected}.`,
  };
}

// ---------------------------------------------------------------- SPF

export type Qualifier = '+' | '-' | '~' | '?';

export interface SpfTerm {
  qualifier: Qualifier;
  mechanism: string;
  value?: string;
}

export interface ParsedSpf {
  terms: SpfTerm[];
  redirect?: string;
  all?: Qualifier;
  unknown: string[];
}

export const isSpf = (txt: string) => /^v=spf1(\s|$)/i.test(txt.trim());

const MECHANISMS = new Set(['all', 'include', 'a', 'mx', 'ptr', 'ip4', 'ip6', 'exists']);
const LOOKUP_MECHANISMS = new Set(['include', 'a', 'mx', 'ptr', 'exists']);

export function parseSpf(record: string): ParsedSpf {
  const out: ParsedSpf = { terms: [], unknown: [] };
  const parts = record.trim().split(/\s+/).slice(1);
  for (const raw of parts) {
    if (!raw) continue;
    const mod = /^([a-z][a-z0-9_.-]*)=(.*)$/i.exec(raw);
    if (mod) {
      if (mod[1]!.toLowerCase() === 'redirect') out.redirect = mod[2]!.toLowerCase();
      continue; // exp= and unknown modifiers don't cost lookups
    }
    const m = /^([+\-~?]?)([a-z0-9]+)(?:[:/](.*))?$/i.exec(raw);
    const mech = m?.[2]?.toLowerCase();
    if (!m || !mech || !MECHANISMS.has(mech)) {
      out.unknown.push(raw);
      continue;
    }
    const qualifier = (m[1] || '+') as Qualifier;
    const value = raw.includes(':') ? raw.slice(raw.indexOf(':') + 1) : undefined;
    out.terms.push({ qualifier, mechanism: mech, value: value?.toLowerCase() });
    if (mech === 'all' && out.all === undefined) out.all = qualifier;
  }
  return out;
}

/** TXT values for a name; [] when there are none or the name doesn't exist. Throw on failure. */
export type TxtResolver = (name: string) => Promise<string[]>;

export interface SpfNode {
  domain: string;
  via: 'root' | 'include' | 'redirect';
  record?: string;
  /** Lookups spent by this record's own terms. */
  lookups: number;
  children: SpfNode[];
  error?: string;
}

export interface SpfCount {
  total: number;
  /** include/redirect targets with no SPF record (or no TXT at all). */
  voids: number;
  loops: string[];
  errors: string[];
  ptr: boolean;
  macros: string[];
  /** Domains reached anywhere in the tree (lowercase). */
  domains: string[];
  truncated: boolean;
  tree: SpfNode;
}

export const SPF_LOOKUP_LIMIT = 10;
const MAX_DEPTH = 10;
const MAX_FETCHES = 40;

/**
 * Recursively count DNS-lookup mechanisms (RFC 7208 §4.6.4): include, a, mx, ptr, exists and
 * the redirect modifier each cost one. Follows include and redirect, detects loops, caps depth
 * and total fetches. Keeps counting past 10 so the UI can say "14 of 10".
 */
export async function countSpfLookups(domain: string, resolve: TxtResolver): Promise<SpfCount> {
  const res: Omit<SpfCount, 'tree'> = {
    total: 0,
    voids: 0,
    loops: [],
    errors: [],
    ptr: false,
    macros: [],
    domains: [],
    truncated: false,
  };
  const cache = new Map<string, Promise<string[]>>();
  let fetches = 0;
  const get = (name: string) => {
    let p = cache.get(name);
    if (!p) {
      fetches++;
      p = resolve(name);
      cache.set(name, p);
    }
    return p;
  };

  const walk = async (name: string, via: SpfNode['via'], stack: string[]): Promise<SpfNode> => {
    const node: SpfNode = { domain: name, via, lookups: 0, children: [] };
    if (stack.includes(name)) {
      const chain = [...stack.slice(stack.indexOf(name)), name].join(' → ');
      res.loops.push(chain);
      node.error = `Loop: ${chain}`;
      return node;
    }
    if (stack.length >= MAX_DEPTH) {
      node.error = 'Too deeply nested; stopped following.';
      res.errors.push(`Stopped at ${name}: includes nested more than ${MAX_DEPTH} deep.`);
      res.truncated = true;
      return node;
    }
    if (!cache.has(name) && fetches >= MAX_FETCHES) {
      node.error = 'Too many records; stopped following.';
      res.truncated = true;
      return node;
    }
    if (!res.domains.includes(name)) res.domains.push(name);
    let txts: string[];
    try {
      txts = await get(name);
    } catch (e) {
      node.error = `Couldn't look up ${name}: ${e instanceof Error ? e.message : String(e)}`;
      res.errors.push(node.error);
      return node;
    }
    const spf = txts.filter(isSpf);
    if (!spf.length) {
      if (via !== 'root') {
        res.voids++;
        node.error = `${via}:${name} has no SPF record`;
        res.errors.push(`${node.error} (permerror).`);
      }
      return node;
    }
    if (spf.length > 1) {
      node.error = `${name} has ${spf.length} SPF records`;
      if (via !== 'root') res.errors.push(`${node.error} (permerror).`);
    }
    node.record = spf[0]!;
    const parsed = parseSpf(node.record);
    const next: Promise<SpfNode>[] = [];
    const follow = (target: string | undefined, kind: 'include' | 'redirect') => {
      if (!target) {
        res.errors.push(`${kind} without a domain in ${name}.`);
        return;
      }
      if (target.includes('%{')) {
        res.macros.push(`${kind}:${target}`);
        return;
      }
      next.push(walk(target.replace(/\.$/, ''), kind, [...stack, name]));
    };
    for (const t of parsed.terms) {
      if (!LOOKUP_MECHANISMS.has(t.mechanism)) continue;
      res.total++;
      node.lookups++;
      if (t.mechanism === 'ptr') res.ptr = true;
      if (t.mechanism === 'include') follow(t.value, 'include');
    }
    // redirect= is ignored when the record has an all mechanism (RFC 7208 §6.1).
    if (parsed.redirect && parsed.all === undefined) {
      res.total++;
      node.lookups++;
      follow(parsed.redirect, 'redirect');
    }
    node.children = await Promise.all(next);
    return node;
  };

  const tree = await walk(domain.toLowerCase(), 'root', []);
  return { ...res, tree };
}

/** Effective "all" qualifier, following redirect= when the root has none. */
export function effectiveAll(tree: SpfNode): { all?: Qualifier; via?: string } {
  if (!tree.record) return {};
  const p = parseSpf(tree.record);
  if (p.all) return { all: p.all };
  const r = tree.children.find((c) => c.via === 'redirect');
  if (r) {
    const sub = effectiveAll(r);
    return sub.all ? { all: sub.all, via: sub.via ?? r.domain } : {};
  }
  return {};
}

export function gradeSpf(txts: string[], count: SpfCount | null, platform: Platform): Check[] {
  const spf = txts.filter(isSpf);
  const g = 'SPF' as const;
  if (!spf.length)
    return [
      {
        id: 'spf-record',
        group: g,
        title: 'SPF record',
        status: 'fail',
        summary: 'No SPF record, so receivers can’t tell who may send for this domain.',
        fix:
          platform === 'google'
            ? 'Add TXT: v=spf1 include:_spf.google.com -all'
            : 'Add TXT: v=spf1 include:spf.protection.outlook.com -all',
        values: [],
      },
    ];
  const values = spf.map((r, i): [string, string] => [spf.length > 1 ? `SPF ${i + 1}` : 'TXT', r]);
  if (spf.length > 1)
    return [
      {
        id: 'spf-record',
        group: g,
        title: 'SPF record',
        status: 'fail',
        summary: `${spf.length} SPF records: receivers treat this as a permanent error.`,
        fix: 'Merge them into one v=spf1 record.',
        values,
      },
    ];
  const checks: Check[] = [
    {
      id: 'spf-record',
      group: g,
      title: 'SPF record',
      status: 'ok',
      summary: 'Exactly one v=spf1 record.',
      values,
    },
  ];

  // Sending service included?
  const want = platform === 'google' ? '_spf.google.com' : 'spf.protection.outlook.com';
  const direct = parseSpf(spf[0]!).terms.some((t) => t.mechanism === 'include' && t.value === want);
  const nested = !direct && !!count?.domains.includes(want);
  const svc = platform === 'google' ? 'Google Workspace' : 'Microsoft 365';
  if (direct || nested)
    checks.push({
      id: 'spf-include',
      group: g,
      title: `Includes ${svc}`,
      status: 'ok',
      summary: nested ? `include:${want} (via a nested include).` : `include:${want}`,
      values: [],
    });
  else
    checks.push({
      id: 'spf-include',
      group: g,
      title: `Includes ${svc}`,
      status:
        platform === 'm365' || platform === 'google'
          ? 'fail'
          : platform === 'filter'
            ? 'warn'
            : 'info',
      summary: `No include:${want}.`,
      fix:
        platform === 'filter'
          ? `Fine if all outbound goes out through the filter; otherwise add include:${want}.`
          : `Add include:${want} before the all mechanism.`,
      values: [],
    });

  if (count) {
    const over = count.total > SPF_LOOKUP_LIMIT;
    const bad = over || count.loops.length > 0;
    checks.push({
      id: 'spf-lookups',
      group: g,
      title: 'DNS lookups',
      status: bad ? 'fail' : count.truncated ? 'warn' : 'ok',
      summary: [
        `${count.total} of ${SPF_LOOKUP_LIMIT}${count.truncated ? '+' : ''} lookups`,
        count.loops.length ? `include loop: ${count.loops[0]}` : '',
        count.macros.length ? `${count.macros.length} macro term(s) not counted` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      fix: over
        ? 'Over 10 is a permanent error: remove unused includes or replace some with ip4:/ip6:.'
        : count.loops.length
          ? 'Remove the include that points back to an earlier record.'
          : count.truncated
            ? 'Too many nested records to count fully; simplify the record.'
            : undefined,
      values: [],
    });
    if (count.errors.length || count.voids > 2)
      checks.push({
        id: 'spf-errors',
        group: g,
        title: 'Includes resolve',
        status: count.voids > 0 ? 'fail' : 'warn',
        summary: [...count.errors, count.voids > 2 ? `${count.voids} void lookups (limit 2).` : '']
          .filter(Boolean)
          .join(' '),
        fix:
          count.voids > 0
            ? 'Remove or correct includes that have no SPF record.'
            : 'Check the record again; a lookup failed.',
        values: [],
      });
  }

  const eff = count ? effectiveAll(count.tree) : { all: parseSpf(spf[0]!).all };
  const viaNote = eff.via ? ` (via redirect=${eff.via})` : '';
  const allCheck = (status: Status, summary: string, fix?: string): Check => ({
    id: 'spf-all',
    group: g,
    title: 'Ends with',
    status,
    summary: summary + viaNote,
    fix,
    values: [],
  });
  switch (eff.all) {
    case '-':
      checks.push(allCheck('ok', '-all: hard fail for everyone else.'));
      break;
    case '~':
      checks.push(allCheck('ok', '~all: soft fail for everyone else.'));
      break;
    case '?':
      checks.push(
        allCheck('warn', '?all: neutral, protects nothing.', 'Change ?all to ~all or -all.'),
      );
      break;
    case '+':
      checks.push(
        allCheck(
          'fail',
          '+all: anyone may send as this domain.',
          'Change +all to -all (or ~all) now.',
        ),
      );
      break;
    default:
      checks.push(
        allCheck(
          'warn',
          'No all mechanism, so unlisted senders are neutral.',
          'End the record with ~all or -all.',
        ),
      );
  }

  if (count?.ptr)
    checks.push({
      id: 'spf-ptr',
      group: g,
      title: 'Uses ptr',
      status: 'warn',
      summary: 'ptr is deprecated (RFC 7208), slow and ignored by some receivers.',
      fix: 'Replace ptr with ip4:/ip6: or a/mx.',
      values: [],
    });
  return checks;
}

// ---------------------------------------------------------------- DMARC

export const isDmarc = (txt: string) => /^v=DMARC1\s*(;|$)/i.test(txt.trim());

export function parseDmarc(record: string): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const part of record.split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim().toLowerCase();
    if (!(k in tags)) tags[k] = part.slice(i + 1).trim();
  }
  return tags;
}

export function gradeDmarc(domain: string, txts: string[]): Check[] {
  const g = 'DMARC' as const;
  const recs = txts.filter(isDmarc);
  const name = `_dmarc.${domain}`;
  if (!recs.length)
    return [
      {
        id: 'dmarc-record',
        group: g,
        title: 'DMARC record',
        status: 'fail',
        summary: `No DMARC record at ${name}.`,
        fix: `Add TXT ${name}: v=DMARC1; p=none; rua=mailto:…, then tighten to quarantine.`,
        values: [],
      },
    ];
  const values = recs.map((r): [string, string] => ['TXT', r]);
  if (recs.length > 1)
    return [
      {
        id: 'dmarc-record',
        group: g,
        title: 'DMARC record',
        status: 'fail',
        summary: `${recs.length} DMARC records: receivers ignore all of them.`,
        fix: 'Keep exactly one v=DMARC1 record.',
        values,
      },
    ];
  const t = parseDmarc(recs[0]!);
  const checks: Check[] = [
    {
      id: 'dmarc-record',
      group: g,
      title: 'DMARC record',
      status: 'ok',
      summary: `Published at ${name}.`,
      values,
    },
  ];
  const p = t.p?.toLowerCase();
  if (p === 'quarantine' || p === 'reject')
    checks.push({
      id: 'dmarc-policy',
      group: g,
      title: 'Policy',
      status: 'ok',
      summary: `p=${p}: failing mail is ${p === 'reject' ? 'rejected' : 'sent to junk'}.`,
      values: [],
    });
  else if (p === 'none')
    checks.push({
      id: 'dmarc-policy',
      group: g,
      title: 'Policy',
      status: 'warn',
      summary: 'p=none: monitoring only, spoofed mail still gets delivered.',
      fix: 'Once reports look clean, move to p=quarantine, then p=reject.',
      values: [],
    });
  else
    checks.push({
      id: 'dmarc-policy',
      group: g,
      title: 'Policy',
      status: 'fail',
      summary: p ? `p=${p} isn't a valid policy.` : 'No p= tag, so the record is invalid.',
      fix: 'Set p=none, p=quarantine or p=reject.',
      values: [],
    });
  if (t.rua)
    checks.push({
      id: 'dmarc-rua',
      group: g,
      title: 'Aggregate reports (rua)',
      status: 'ok',
      summary: 'Reports are sent.',
      values: [['rua', t.rua]],
    });
  else
    checks.push({
      id: 'dmarc-rua',
      group: g,
      title: 'Aggregate reports (rua)',
      status: 'warn',
      summary: 'No rua, so nobody sees who sends as this domain.',
      fix: 'Add rua=mailto:<reporting address> (a DMARC report service works best).',
      values: [],
    });
  if (t.pct !== undefined) {
    const n = Number(t.pct);
    if (Number.isFinite(n) && n < 100)
      checks.push({
        id: 'dmarc-pct',
        group: g,
        title: 'Percentage (pct)',
        status: 'warn',
        summary: `pct=${t.pct}: the policy applies to only ${n}% of failing mail.`,
        fix: 'Remove pct (defaults to 100) once you’re confident.',
        values: [],
      });
  }
  const sp = t.sp?.toLowerCase();
  checks.push({
    id: 'dmarc-sp',
    group: g,
    title: 'Subdomain policy (sp)',
    status: 'info',
    summary: sp ? `sp=${sp}` : `Not set: subdomains use p=${p ?? 'none'}.`,
    values: [],
  });
  return checks;
}

// ---------------------------------------------------------------- DKIM

/*
 * Microsoft 365 DKIM CNAME targets. Two styles are in use:
 *   older: selector1-contoso-com._domainkey.contoso.onmicrosoft.com
 *   newer (domains set up from 2025): selector1-contoso-com._domainkey.contoso.<partition>.dkim.mail.microsoft
 *          e.g. ….contoso.n-v1.dkim.mail.microsoft
 */
// Source: Microsoft Learn, "Configure DKIM" (checked 2026-11): partition label looks like `n-v1`.
// Techs should copy the exact value from the Defender portal or Get-DkimSigningConfig.
const DKIM_TARGET =
  /^(selector[12])-([a-z0-9-]+)\._domainkey\.([a-z0-9-]+)\.(onmicrosoft\.com|[a-z0-9-]+\.dkim\.mail\.microsoft)$/;

export function parseDkimTarget(target: string): {
  selector: string;
  domainPart: string;
  tenant: string;
  style: 'onmicrosoft' | 'dkim.mail.microsoft';
} | null {
  const m = DKIM_TARGET.exec(stripDot(target));
  if (!m) return null;
  return {
    selector: m[1]!,
    domainPart: m[2]!,
    tenant: m[3]!,
    style: m[4] === 'onmicrosoft.com' ? 'onmicrosoft' : 'dkim.mail.microsoft',
  };
}

export function gradeDkim(
  selector: 'selector1' | 'selector2',
  domain: string,
  cnames: string[],
  platform: Platform,
): Check {
  const name = `${selector}._domainkey.${domain}`;
  const target = cnames[0] ? stripDot(cnames[0]) : undefined;
  const base = {
    id: `dkim-${selector}`,
    group: 'DKIM' as const,
    title: selector,
    values: target ? ([['CNAME', target]] as [string, string][]) : [],
  };
  if (!target)
    return {
      ...base,
      status: expectsM365(platform) ? 'fail' : 'info',
      summary: `No CNAME at ${name}.`,
      fix: expectsM365(platform)
        ? 'Defender portal › Email authentication › DKIM: publish both CNAMEs, then enable signing.'
        : 'Only needed if this domain sends from Microsoft 365.',
    };
  const t = parseDkimTarget(target);
  if (!t)
    return {
      ...base,
      status: 'warn',
      summary: `Points somewhere other than Microsoft 365.`,
      fix: 'Use the CNAME value shown in the Defender portal DKIM page.',
    };
  if (t.selector !== selector)
    return {
      ...base,
      status: 'warn',
      summary: `Points at Microsoft’s ${t.selector} key, not ${selector}.`,
      fix: `Point ${selector} at the ${selector}-… value from the Defender portal.`,
    };
  if (t.domainPart !== dashed(domain))
    return {
      ...base,
      status: 'warn',
      summary: `Microsoft target, but for “${t.domainPart}”, not ${dashed(domain)}.`,
      fix: 'Copy this domain’s own CNAME value from the Defender portal.',
    };
  return {
    ...base,
    status: 'ok',
    summary: `Microsoft 365 (${t.tenant}, ${t.style === 'onmicrosoft' ? 'onmicrosoft.com' : 'dkim.mail.microsoft'} style).`,
  };
}

// ---------------------------------------------------------------- Microsoft 365 CNAMEs

interface CnameSpec {
  id: string;
  label: string;
  expected: string;
  /** Missing record grade, by platform. */
  missing: (p: Platform) => Status;
  missingFix: string;
  purpose: string;
}

export const CNAME_SPECS: CnameSpec[] = [
  {
    id: 'autodiscover',
    label: 'autodiscover',
    expected: 'autodiscover.outlook.com',
    missing: (p) => (expectsM365(p) ? 'fail' : 'info'),
    missingFix: 'Add CNAME autodiscover → autodiscover.outlook.com.',
    purpose: 'Outlook and phone mail setup',
  },
  {
    id: 'enterpriseregistration',
    label: 'enterpriseregistration',
    expected: 'enterpriseregistration.windows.net',
    missing: () => 'info',
    missingFix: 'Optional: add CNAME → enterpriseregistration.windows.net for device registration.',
    purpose: 'Entra device registration',
  },
  {
    id: 'enterpriseenrollment',
    label: 'enterpriseenrollment',
    expected: 'enterpriseenrollment.manage.microsoft.com',
    missing: () => 'info',
    missingFix:
      'Optional: add CNAME → enterpriseenrollment.manage.microsoft.com to simplify Intune enrolment.',
    purpose: 'Intune enrolment',
  },
];

export function gradeCname(
  spec: CnameSpec,
  domain: string,
  cnames: string[],
  platform: Platform,
): Check {
  const name = `${spec.label}.${domain}`;
  const target = cnames[0] ? stripDot(cnames[0]) : undefined;
  const base = {
    id: spec.id,
    group: 'Microsoft 365' as const,
    title: spec.label,
    values: target ? ([['CNAME', target]] as [string, string][]) : [],
  };
  if (!target)
    return {
      ...base,
      status: spec.missing(platform),
      summary: `No CNAME at ${name} (${spec.purpose}).`,
      fix: spec.missingFix,
    };
  if (target === spec.expected)
    return { ...base, status: 'ok', summary: `Points to ${spec.expected}.` };
  return {
    ...base,
    status: 'warn',
    summary: `Points to ${target}, not ${spec.expected}.`,
    fix:
      spec.id === 'autodiscover'
        ? 'Fine for on-premises or hybrid Exchange; for Exchange Online use autodiscover.outlook.com.'
        : `Change the CNAME to ${spec.expected}.`,
  };
}

// ---------------------------------------------------------------- Summary

export const STATUS_ORDER: Status[] = ['fail', 'warn', 'ok', 'info'];
const STATUS_WORD: Record<Status, string> = { fail: 'Fail', warn: 'Warn', ok: 'OK', info: 'Info' };

export function tally(checks: Check[]): Record<Status, number> {
  const t: Record<Status, number> = { fail: 0, warn: 0, ok: 0, info: 0 };
  for (const c of checks) t[c.status]++;
  return t;
}

/** "2 Fail · 1 Warn · 6 OK" (zero counts left out). */
export function summaryLine(checks: Check[]): string {
  const t = tally(checks);
  return STATUS_ORDER.filter((s) => t[s] > 0)
    .map((s) => `${t[s]} ${STATUS_WORD[s]}`)
    .join(' · ');
}

export function worst(checks: Check[]): Status {
  const t = tally(checks);
  return t.fail ? 'fail' : t.warn ? 'warn' : t.ok ? 'ok' : 'info';
}

export const statusWord = (s: Status) => STATUS_WORD[s];

/** Lines for a ticket/ITGlue note. */
export function exportRows(checks: Check[]): [string, string][] {
  const rows: [string, string][] = [];
  for (const c of checks) {
    rows.push([
      `${c.group} ${c.title}`,
      `${STATUS_WORD[c.status].toUpperCase()}: ${c.summary}${c.fix ? ` Fix: ${c.fix}` : ''}`,
    ]);
    for (const [k, v] of c.values) rows.push([`  ${k}`, v]);
  }
  return rows;
}

// ---------------------------------------------------------------- All together

export interface MailAnswers {
  mxRcode: string;
  mx: string[];
  rootTxt: string[];
  dmarcTxt: string[];
  selector1: string[];
  selector2: string[];
  cnames: Record<string, string[]>;
}

export function gradeAll(domain: string, a: MailAnswers, spf: SpfCount | null): Check[] {
  const mx = classifyMx(a.mx.map(parseMx).filter((r): r is MxRecord => !!r));
  const checks: Check[] = [gradeMx(domain, a.mxRcode, mx)];
  if (a.mxRcode === 'NXDOMAIN') return checks;
  checks.push(...gradeSpf(a.rootTxt, spf, mx.platform));
  checks.push(...gradeDmarc(domain, a.dmarcTxt));
  checks.push(gradeDkim('selector1', domain, a.selector1, mx.platform));
  checks.push(gradeDkim('selector2', domain, a.selector2, mx.platform));
  for (const spec of CNAME_SPECS)
    checks.push(gradeCname(spec, domain, a.cnames[spec.id] ?? [], mx.platform));
  return checks;
}
