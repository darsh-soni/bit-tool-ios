import { isIPv4, isIPv6 } from '../../lib/detect';
import type { RdapSummary } from '../../lib/rdap';

export const TRACE_URL = 'https://1.1.1.1/cdn-cgi/trace';
export const IPIFY64_URL = 'https://api64.ipify.org?format=json';
export const IPIFY4_URL = 'https://api.ipify.org?format=json';

export const PROVIDERS = {
  trace: 'Cloudflare trace',
  ipify64: 'ipify (api64)',
  ipify4: 'ipify (api)',
} as const;
export type SourceId = keyof typeof PROVIDERS;

/** Cloudflare's /cdn-cgi/trace: one key=value per line (fl, h, ip, ts, visit_scheme, uag, colo, loc…). */
export function parseTrace(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf('=');
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

/** ipify JSON: { "ip": "…" }. */
export function parseIpify(json: unknown): string | null {
  const ip = (json as { ip?: unknown } | null)?.ip;
  return typeof ip === 'string' && (isIPv4(ip) || isIPv6(ip)) ? ip : null;
}

export interface Sourced {
  value: string;
  provider: string;
}

export interface Addresses {
  v4?: Sourced;
  v6?: Sourced;
  ipv6Works: boolean;
  /** Cloudflare edge location (colo) and country (loc), when the trace answered. */
  colo?: string;
  loc?: string;
}

/**
 * Combine whichever sources answered. Each value is null if that source failed.
 * IPv4 prefers api.ipify.org (v4-only); IPv6 comes from whichever dual-stack source saw one.
 */
export function pickAddresses(r: {
  trace: Record<string, string> | null;
  ipify64: string | null;
  ipify4: string | null;
}): Addresses {
  const traceIp = r.trace?.ip ?? null;
  const cand: [string | null, SourceId][] = [
    [r.ipify4, 'ipify4'],
    [traceIp, 'trace'],
    [r.ipify64, 'ipify64'],
  ];
  const v4 = cand.find(([ip]) => ip && isIPv4(ip));
  const v6 = [...cand].reverse().find(([ip]) => ip && isIPv6(ip));
  return {
    v4: v4 ? { value: v4[0]!, provider: PROVIDERS[v4[1]] } : undefined,
    v6: v6 ? { value: v6[0]!, provider: PROVIDERS[v6[1]] } : undefined,
    ipv6Works: !!v6,
    colo: r.trace?.colo || undefined,
    loc: r.trace?.loc || undefined,
  };
}

export interface NetworkInfo {
  org?: string;
  netName?: string;
  country?: string;
  range?: string;
  asn: string;
  registry: string;
}

/** Facts from RDAP on the address. ASN is only shown when the registry includes it. */
export function networkInfo(s: RdapSummary, registry: string): NetworkInfo {
  return {
    org: s.org,
    netName: s.netName,
    country: s.country,
    range: s.cidrs?.join(', ') ?? s.range,
    asn: s.asns?.length ? s.asns.map((n) => `AS${n}`).join(', ') : `Not provided by ${registry}`,
    registry,
  };
}

/** Country code → name, falling back to the code. */
export function countryName(code: string | undefined): string | undefined {
  if (!code) return undefined;
  try {
    const n = new Intl.DisplayNames(['en-CA'], { type: 'region' }).of(code.toUpperCase());
    return n && n !== code.toUpperCase() ? `${n} (${code.toUpperCase()})` : code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}
