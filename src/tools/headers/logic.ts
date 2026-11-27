/** Email header analysis. Pure: parse, unfold, read auth results, order the Received chain. */

export interface Header {
  name: string;
  value: string;
}

/**
 * Split raw headers into fields. Unfolds continuation lines (leading space/tab), stops at the
 * first blank line after the headers (the body), and skips junk lines such as a pasted
 * mbox "From " separator.
 */
export function parseHeaders(raw: string): Header[] {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const out: Header[] = [];
  for (const line of lines) {
    if (line.trim() === '') {
      if (out.length) break;
      continue;
    }
    if (/^[ \t]/.test(line)) {
      const last = out[out.length - 1];
      if (last) last.value = `${last.value} ${line.trim()}`.trim();
      continue;
    }
    const m = /^([!-9;-~]+):[ \t]?(.*)$/.exec(line);
    if (m) out.push({ name: m[1]!, value: m[2]!.trim() });
  }
  return out;
}

const lc = (s: string) => s.toLowerCase();
export const getAll = (h: Header[], name: string) =>
  h.filter((x) => lc(x.name) === lc(name)).map((x) => x.value);
export const getFirst = (h: Header[], name: string): string | undefined => getAll(h, name)[0];

/** Pull the email address out of `"Name" <a@b.example>` or a bare address. */
export function extractAddress(value: string | undefined): string | null {
  if (!value) return null;
  const angle = /<([^<>@\s]+@[^<>\s]+)>/.exec(value);
  if (angle) return angle[1]!.toLowerCase();
  const bare = /([A-Za-z0-9._%+'=-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/.exec(value);
  return bare ? bare[1]!.toLowerCase() : null;
}

export const domainOf = (address: string | null): string | null =>
  address && address.includes('@') ? address.split('@').pop()!.toLowerCase() : null;

/** True when one domain equals or is a subdomain of the other (bounce.example.com ~ example.com). */
export function domainsAligned(a: string, b: string): boolean {
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

// ---------- Dates ----------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const ZONES: Record<string, number> = {
  UT: 0,
  UTC: 0,
  GMT: 0,
  Z: 0,
  EST: -300,
  EDT: -240,
  CST: -360,
  CDT: -300,
  MST: -420,
  MDT: -360,
  PST: -480,
  PDT: -420,
};

/** Parse an RFC 5322 date ("Wed, 26 Nov 2026 14:03:02 +0000 (UTC)") to epoch ms. */
export function parseMailDate(s: string): number | null {
  const m =
    /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*([+-]\d{4}|[A-Za-z]{1,5})?/.exec(
      s,
    );
  if (!m) return null;
  const mon = MONTHS.indexOf(m[2]!.toLowerCase());
  if (mon < 0) return null;
  let year = Number(m[3]);
  if (year < 100) year += year < 50 ? 2000 : 1900;
  let offset = 0;
  const z = m[7];
  if (z && /^[+-]\d{4}$/.test(z)) {
    const sign = z[0] === '-' ? -1 : 1;
    offset = sign * (Number(z.slice(1, 3)) * 60 + Number(z.slice(3, 5)));
  } else if (z) offset = ZONES[z.toUpperCase()] ?? 0;
  const utc = Date.UTC(year, mon, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0));
  return utc - offset * 60_000;
}

// ---------- Authentication results ----------

export type AuthStatus = 'ok' | 'warn' | 'fail' | 'info';

export interface AuthResult {
  method: 'spf' | 'dkim' | 'dmarc' | 'compauth' | 'arc';
  result: string;
  status: AuthStatus;
  /** e.g. "header.d=example.com" or "reason=100". */
  detail: string;
  source: 'Authentication-Results' | 'ARC-Authentication-Results';
}

export function authStatus(result: string): AuthStatus {
  switch (result.toLowerCase()) {
    case 'pass':
    case 'bestguesspass':
      return 'ok';
    case 'softfail':
    case 'neutral':
    case 'temperror':
    case 'policy':
      return 'warn';
    case 'fail':
    case 'hardfail':
    case 'none':
    case 'permerror':
      return 'fail';
    default:
      return 'info';
  }
}

const METHODS = ['spf', 'dkim', 'dmarc', 'compauth', 'arc'] as const;

/** Parse the method=result clauses of one Authentication-Results value. */
export function parseAuthResults(value: string, source: AuthResult['source']): AuthResult[] {
  // Drop the authserv-id (and ARC's "i=1;") before the first method clause.
  const clauses = value.split(';').map((c) => c.trim());
  const out: AuthResult[] = [];
  for (const clause of clauses) {
    const m = /^([a-z]+)\s*=\s*([a-z]+)\b\s*(.*)$/i.exec(clause);
    if (!m) continue;
    const method = m[1]!.toLowerCase() as AuthResult['method'];
    if (!(METHODS as readonly string[]).includes(method)) continue;
    const result = m[2]!.toLowerCase();
    const detail = m[3]!
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    out.push({ method, result, status: authStatus(result), detail, source });
  }
  return out;
}

/**
 * Authentication results from the topmost (most recent, i.e. your own server's)
 * Authentication-Results header; ARC results are kept separately as a fallback/extra.
 */
export function authResults(h: Header[]): { main: AuthResult[]; arc: AuthResult[] } {
  const ar = getAll(h, 'Authentication-Results');
  const main = ar.length ? parseAuthResults(ar.join('; '), 'Authentication-Results') : [];
  // Keep the first result per method from the topmost header(s).
  const seen = new Set<string>();
  const dedup = main.filter((r) => (seen.has(r.method) ? false : (seen.add(r.method), true)));
  const arcRaw = getAll(h, 'ARC-Authentication-Results');
  const arc = arcRaw.length
    ? parseAuthResults(arcRaw[0]!, 'ARC-Authentication-Results').filter((r) => r.method !== 'arc')
    : [];
  return { main: dedup, arc };
}

// ---------- Received chain ----------

export interface Hop {
  index: number;
  from: string | null;
  by: string | null;
  with: string | null;
  ips: string[];
  time: number | null;
  rawDate: string | null;
  /** Seconds since the previous hop; null when unknown. Negative means clock skew. */
  delay: number | null;
  slow: boolean;
  raw: string;
}

export const SLOW_HOP_SECONDS = 60;

const IPV4 = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;

/** Loose IPv6 check for tokens found in Received headers. */
export function looksLikeIPv6(t: string): boolean {
  if (!/^[0-9a-f:]+$/i.test(t) || (t.match(/:/g) ?? []).length < 2) return false;
  const dbl = t.split('::');
  if (dbl.length > 2) return false;
  const groups = t.split(':').filter(Boolean);
  if (groups.some((g) => g.length > 4)) return false;
  return dbl.length === 2 ? groups.length <= 7 : groups.length === 8;
}

export function parseReceived(value: string, index = 0): Omit<Hop, 'delay' | 'slow'> {
  const semi = value.lastIndexOf(';');
  const rawDate = semi >= 0 ? value.slice(semi + 1).trim() : null;
  const body = semi >= 0 ? value.slice(0, semi) : value;
  const word = (kw: string) => {
    const m = new RegExp(`(?:^|\\s)${kw}\\s+([^\\s;()]+)`, 'i').exec(body);
    return m ? m[1]! : null;
  };
  const ips = new Set<string>();
  for (const m of body.matchAll(IPV4)) ips.add(m[0]);
  for (const tok of body.split(/[\s[\]()<>,;=]+/)) {
    const v = tok.replace(/^IPv6:/i, '');
    if (looksLikeIPv6(v)) ips.add(v.toLowerCase());
  }
  return {
    index,
    from: word('from'),
    by: word('by'),
    with: word('with'),
    ips: [...ips],
    time: rawDate ? parseMailDate(rawDate) : null,
    rawDate,
    raw: value,
  };
}

/** Received headers, oldest first, with per-hop delay. */
export function receivedChain(h: Header[]): Hop[] {
  const hops = getAll(h, 'Received')
    .reverse()
    .map((v, i) => parseReceived(v, i + 1));
  let prev: number | null = null;
  return hops.map((hop) => {
    const delay = hop.time !== null && prev !== null ? Math.round((hop.time - prev) / 1000) : null;
    if (hop.time !== null) prev = hop.time;
    return { ...hop, delay, slow: delay !== null && delay > SLOW_HOP_SECONDS };
  });
}

export function formatDelay(s: number): string {
  const a = Math.abs(s);
  const txt =
    a < 60
      ? `${a} s`
      : a < 3600
        ? `${Math.floor(a / 60)} min ${a % 60} s`
        : `${Math.floor(a / 3600)} h ${Math.floor((a % 3600) / 60)} min`;
  return s < 0 ? `−${txt} (clock skew)` : txt;
}

// ---------- Microsoft 365 ----------

/** Spam confidence level meanings (Microsoft Learn, "Spam confidence level", checked 2026-11). */
export function sclMeaning(scl: number): { text: string; status: AuthStatus } {
  if (scl === -1)
    return { text: 'Skipped spam filtering (safe sender, allow rule or internal)', status: 'info' };
  if (scl <= 1) return { text: 'Not spam', status: 'ok' };
  if (scl <= 4) return { text: 'Not spam (unusual value)', status: 'ok' };
  if (scl <= 6) return { text: 'Spam: goes to Junk by default', status: 'warn' };
  if (scl === 7)
    return {
      text: 'Set by another feature (e.g. a DMARC failure policy), not the spam filter',
      status: 'warn',
    };
  return { text: 'High confidence spam: quarantined or Junk', status: 'fail' };
}

/** X-Forefront-Antispam-Report field labels and value meanings. Some SFV wording is from memory <!-- verify --> */
export const FOREFRONT_FIELDS: Record<string, string> = {
  CIP: 'Connecting IP',
  CTRY: 'Source country',
  LANG: 'Language',
  SCL: 'Spam confidence level',
  SFV: 'Spam filtering verdict',
  CAT: 'Protection policy category',
  IPV: 'IP reputation',
  H: 'HELO / EHLO name',
  PTR: 'Reverse DNS (PTR) of the connecting IP',
  DIR: 'Direction',
  SRV: 'Bulk',
  SFP: 'Spoof',
};

export const SFV_MEANING: Record<string, string> = {
  NSPM: 'Not spam',
  SPM: 'Marked as spam by filtering',
  SKS: 'Marked as spam before filtering (e.g. mail flow rule)',
  SKA: 'Skipped filtering: allowed by policy (allow list)',
  SKB: 'Marked as spam: blocked sender or domain',
  SKI: 'Skipped filtering: intra-organization',
  SKN: 'Marked as not spam before filtering (e.g. mail flow rule)',
  SKQ: 'Released from quarantine',
  SFE: 'Skipped filtering: user safe sender',
  BLK: 'Blocked: user blocked sender',
};

export const CAT_MEANING: Record<string, string> = {
  NONE: 'No category',
  BULK: 'Bulk',
  DIMP: 'Domain impersonation',
  GIMP: 'Mailbox intelligence impersonation',
  HPHSH: 'High confidence phishing',
  HPHISH: 'High confidence phishing',
  HSPM: 'High confidence spam',
  MALW: 'Malware',
  PHSH: 'Phishing',
  SPM: 'Spam',
  SPOOF: 'Spoofing',
  UIMP: 'User impersonation',
  AMP: 'Anti-malware',
  SAP: 'Safe attachments',
  BIMP: 'Brand impersonation',
  FTBP: 'File type block (anti-malware policy)',
  OSPM: 'Outbound spam',
  FTBP: 'Filtered by file type',
  INTOS: 'Intra-organization phishing',
  ONPM: 'Not spam (on-premises)',
};

export const IPV_MEANING: Record<string, string> = {
  CAL: 'Skipped filtering: IP is on the connection allow list',
  NLI: 'Not on any IP reputation list',
};

export const DIR_MEANING: Record<string, string> = {
  INB: 'Inbound',
  OUT: 'Outbound',
  INT: 'Internal',
};

export function parseForefront(value: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of value.split(';')) {
    const i = part.indexOf(':');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim().toUpperCase();
    if (!k || out[k] !== undefined) continue;
    out[k] = part.slice(i + 1).trim();
  }
  return out;
}

export interface MsHint {
  label: string;
  value: string;
  meaning?: string;
  status?: AuthStatus;
}

export function microsoftHints(h: Header[]): MsHint[] {
  const out: MsHint[] = [];
  const sclRaw = getFirst(h, 'X-MS-Exchange-Organization-SCL');
  if (sclRaw !== undefined && /^-?\d+$/.test(sclRaw.trim())) {
    const n = Number(sclRaw.trim());
    const m = sclMeaning(n);
    out.push({ label: 'SCL (Exchange)', value: String(n), meaning: m.text, status: m.status });
  }
  const ff = getFirst(h, 'X-Forefront-Antispam-Report');
  if (ff) {
    const f = parseForefront(ff);
    for (const key of ['CIP', 'CTRY', 'SFV', 'CAT', 'SCL', 'IPV', 'DIR', 'H', 'PTR', 'SRV']) {
      const v = f[key];
      if (v === undefined || v === '') continue;
      let meaning: string | undefined;
      let status: AuthStatus | undefined;
      if (key === 'SFV') {
        meaning = SFV_MEANING[v.toUpperCase()];
        status = /^(SPM|SKS|SKB|BLK)$/i.test(v) ? 'warn' : undefined;
      } else if (key === 'CAT') {
        meaning = CAT_MEANING[v.toUpperCase()];
        status = /^(HPHSH|HPHISH|PHSH|MALW|HSPM)$/i.test(v)
          ? 'fail'
          : /^(NONE|ONPM)$/i.test(v)
            ? undefined
            : 'warn';
      } else if (key === 'SCL' && /^-?\d+$/.test(v)) {
        const m = sclMeaning(Number(v));
        meaning = m.text;
        status = m.status;
      } else if (key === 'IPV') meaning = IPV_MEANING[v.toUpperCase()];
      else if (key === 'DIR') meaning = DIR_MEANING[v.toUpperCase()];
      out.push({ label: `${key} · ${FOREFRONT_FIELDS[key]}`, value: v, meaning, status });
    }
  }
  const msas = getFirst(h, 'X-Microsoft-Antispam');
  const bcl = msas ? /BCL:(\d)/i.exec(msas) : null;
  if (bcl) {
    const n = Number(bcl[1]);
    out.push({
      label: 'BCL · Bulk complaint level',
      value: String(n),
      meaning:
        n === 0
          ? 'Not from a bulk sender'
          : n <= 3
            ? 'Bulk sender with few complaints'
            : n <= 7
              ? 'Bulk sender with a mixed number of complaints'
              : 'Bulk sender with many complaints',
      status: n >= 7 ? 'warn' : undefined,
    });
  }
  return out;
}

// ---------- Whole analysis ----------

export interface Analysis {
  headers: Header[];
  summary: [string, string][];
  auth: AuthResult[];
  arc: AuthResult[];
  hops: Hop[];
  totalSeconds: number | null;
  ms: MsHint[];
  warnings: string[];
}

const SUMMARY_FIELDS = ['From', 'Reply-To', 'Return-Path', 'To', 'Subject', 'Date', 'Message-ID'];

export function analyze(raw: string): Analysis | null {
  const headers = parseHeaders(raw);
  if (headers.length === 0) return null;
  const summary: [string, string][] = [];
  for (const f of SUMMARY_FIELDS) {
    const v = getFirst(headers, f);
    if (v) summary.push([f, v]);
  }
  const { main, arc } = authResults(headers);
  const hops = receivedChain(headers);
  const times = hops.map((h) => h.time).filter((t): t is number => t !== null);
  const totalSeconds =
    times.length >= 2 ? Math.round((times[times.length - 1]! - times[0]!) / 1000) : null;

  const warnings: string[] = [];
  const from = extractAddress(getFirst(headers, 'From'));
  const fromDomain = domainOf(from);
  const rp = extractAddress(getFirst(headers, 'Return-Path'));
  const rpDomain = domainOf(rp);
  if (fromDomain && rpDomain && !domainsAligned(fromDomain, rpDomain))
    warnings.push(
      `From domain (${fromDomain}) differs from Return-Path domain (${rpDomain}). Common for newsletters and mail services, but also for spoofing: check DMARC.`,
    );
  const replyTo = extractAddress(getFirst(headers, 'Reply-To'));
  if (from && replyTo && replyTo !== from)
    warnings.push(
      `Reply-To (${replyTo}) differs from From (${from}). Replies go somewhere else: a classic phishing sign if unexpected.`,
    );
  if (hops.some((h) => h.delay !== null && h.delay < -60))
    warnings.push('Some hops go back in time: a server clock is wrong, so delays are approximate.');

  return {
    headers,
    summary,
    auth: main,
    arc,
    hops,
    totalSeconds,
    ms: microsoftHints(headers),
    warnings,
  };
}

/** One-line summary for Recent results (no personal data). */
export function shortSummary(a: Analysis): string {
  const parts = [`${a.hops.length} hop${a.hops.length === 1 ? '' : 's'}`];
  const dmarc = (a.auth.length ? a.auth : a.arc).find((r) => r.method === 'dmarc');
  if (dmarc) parts.push(`DMARC ${dmarc.result}`);
  return `Headers: ${parts.join(', ')}`;
}
