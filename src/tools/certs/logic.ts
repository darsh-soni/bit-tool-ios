/**
 * Certificate lookup from Certificate Transparency logs via crt.sh's JSON output.
 * Pure parsing and grading; the view fetches through fetcher.ts.
 */
import { normaliseDomain, normaliseEmail } from '../../lib/detect';
import { gradeExpiry, type ExpiryGrade } from '../whois/logic';

export const PROVIDER = 'crt.sh';
export const CRT_TIMEOUT_MS = 20_000;

/** crt.sh query: the domain itself, or every subdomain with the %. wildcard. */
export function crtQuery(domain: string, subdomains: boolean): string {
  return subdomains ? `%.${domain}` : domain;
}

export const crtJsonUrl = (domain: string, subdomains: boolean) =>
  `https://crt.sh/?q=${encodeURIComponent(crtQuery(domain, subdomains))}&output=json`;

/** The human page on crt.sh, for opening in Safari when the browser request is blocked. */
export const crtPageUrl = (domain: string, subdomains: boolean) =>
  `https://crt.sh/?q=${encodeURIComponent(crtQuery(domain, subdomains))}`;

/** Domain, URL host or email domain. */
export function certDomain(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  const email = normaliseEmail(s);
  if (email) return email.slice(email.lastIndexOf('@') + 1);
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    try {
      s = new URL(s).hostname;
    } catch {
      return null;
    }
  }
  return normaliseDomain(s.replace(/^\*\./, '').replace(/^%\./, ''));
}

interface RawEntry {
  id?: number;
  issuer_name?: string;
  common_name?: string;
  name_value?: string;
  not_before?: string;
  not_after?: string;
  serial_number?: string;
  entry_timestamp?: string;
}

export interface Cert {
  serial: string;
  commonName: string;
  sans: string[];
  issuer: string;
  issuerFull: string;
  notBefore: string;
  notAfter: string;
  /** crt.sh entry ids (precertificate and leaf are logged separately). */
  ids: number[];
}

/** crt.sh timestamps have no zone but are UTC. */
export function utc(ts: string): string {
  const s = ts.trim();
  return /(?:Z|[+-]\d\d:?\d\d)$/.test(s) ? s : `${s}Z`;
}

/** "C=US, O=Let's Encrypt, CN=R11" → "Let's Encrypt R11". */
export function shortIssuer(dn: string): string {
  const parts: Record<string, string> = {};
  // Split on commas not inside quotes.
  for (const m of dn.matchAll(/(\w+)=("(?:[^"]*)"|[^,]*)/g)) {
    const key = m[1]!.toUpperCase();
    if (!(key in parts)) parts[key] = m[2]!.replace(/^"|"$/g, '').trim();
  }
  const o = parts.O;
  const cn = parts.CN;
  if (o && cn) return cn.toLowerCase().includes(o.toLowerCase()) ? cn : `${o} ${cn}`;
  return cn ?? o ?? dn.trim();
}

/**
 * Parse crt.sh JSON: de-duplicate by issuer + serial (merging SANs and ids), newest first.
 * Throws on a response that isn't an array.
 */
export function parseCrtSh(json: unknown): Cert[] {
  if (!Array.isArray(json)) throw new Error('crt.sh sent an unexpected response.');
  const byKey = new Map<string, Cert>();
  for (const raw of json as RawEntry[]) {
    if (!raw || typeof raw !== 'object') continue;
    const serial = (raw.serial_number ?? '').toLowerCase().replace(/^0+(?=.)/, '');
    if (!serial || !raw.not_before || !raw.not_after) continue;
    const issuerFull = raw.issuer_name ?? '';
    const key = `${issuerFull}|${serial}`;
    const sans = (raw.name_value ?? '')
      .split('\n')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const existing = byKey.get(key);
    if (existing) {
      for (const n of sans) if (!existing.sans.includes(n)) existing.sans.push(n);
      if (raw.id !== undefined && !existing.ids.includes(raw.id)) existing.ids.push(raw.id);
      continue;
    }
    byKey.set(key, {
      serial,
      commonName: (raw.common_name ?? '').trim().toLowerCase() || sans[0] || '(no common name)',
      sans,
      issuer: shortIssuer(issuerFull),
      issuerFull,
      notBefore: utc(raw.not_before),
      notAfter: utc(raw.not_after),
      ids: raw.id !== undefined ? [raw.id] : [],
    });
  }
  const certs = [...byKey.values()];
  for (const c of certs) c.sans.sort();
  return certs.sort(
    (a, b) => Date.parse(b.notBefore) - Date.parse(a.notBefore) || b.serial.localeCompare(a.serial),
  );
}

export const isValidNow = (c: Cert, now: Date): boolean =>
  Date.parse(c.notBefore) <= now.getTime() && now.getTime() < Date.parse(c.notAfter);

export function isNotYetValid(c: Cert, now: Date): boolean {
  return Date.parse(c.notBefore) > now.getTime();
}

/** Days left: Warn under 30, Fail expired (same rules as domain expiry). */
export function certExpiry(c: Cert, now: Date): ExpiryGrade | null {
  return gradeExpiry(c.notAfter, now);
}

export const day = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? iso : new Date(t).toISOString().slice(0, 10);
};

export function exportRows(certs: Cert[], now: Date): [string, string][] {
  return certs.map((c) => {
    const g = certExpiry(c, now);
    return [
      c.commonName,
      `${c.issuer}, ${day(c.notBefore)} → ${day(c.notAfter)}${g ? ` (${g.text})` : ''}, serial ${c.serial}${
        c.sans.length > 1 ? `, SANs: ${c.sans.join(' ')}` : ''
      }`,
    ];
  });
}
