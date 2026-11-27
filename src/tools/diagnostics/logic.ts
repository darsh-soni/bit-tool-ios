/** Diagnostics: probe every live service from the device and describe the device itself. */
import { FetchError, fetchText } from '../../lib/fetcher';

export const SAMPLE_DOMAIN = 'bercell.com';

export interface Endpoint {
  id: string;
  name: string;
  provider: string;
  url: string;
  headers?: Record<string, string>;
  /** Which phase/tool uses it. */
  usedBy: string;
}

export const ENDPOINTS: Endpoint[] = [
  {
    id: 'cf-doh',
    name: 'DNS-over-HTTPS (Cloudflare)',
    provider: 'Cloudflare DNS',
    url: `https://cloudflare-dns.com/dns-query?name=${SAMPLE_DOMAIN}&type=MX`,
    headers: { accept: 'application/dns-json' },
    usedBy: 'DNS lookup, Mail & M365 health',
  },
  {
    id: 'google-doh',
    name: 'DNS-over-HTTPS (Google)',
    provider: 'Google DNS',
    url: `https://dns.google/resolve?name=${SAMPLE_DOMAIN}&type=MX`,
    usedBy: 'DNS lookup, Mail & M365 health',
  },
  {
    id: 'rdap-domain',
    name: 'RDAP domain',
    provider: 'rdap.org',
    url: `https://rdap.org/domain/${SAMPLE_DOMAIN}`,
    headers: { accept: 'application/rdap+json, application/json' },
    usedBy: 'WHOIS (RDAP)',
  },
  {
    id: 'rdap-ip',
    name: 'RDAP IP',
    provider: 'rdap.org',
    url: 'https://rdap.org/ip/1.1.1.1',
    headers: { accept: 'application/rdap+json, application/json' },
    usedBy: 'My connection, WHOIS (RDAP)',
  },
  {
    id: 'cf-trace',
    name: 'Public IP (Cloudflare trace)',
    provider: 'Cloudflare',
    url: 'https://1.1.1.1/cdn-cgi/trace',
    usedBy: 'My connection',
  },
  {
    id: 'ipify64',
    name: 'Public IP (ipify, IPv6-capable)',
    provider: 'ipify',
    url: 'https://api64.ipify.org?format=json',
    usedBy: 'My connection',
  },
  {
    id: 'ipify',
    name: 'Public IP (ipify, IPv4)',
    provider: 'ipify',
    url: 'https://api.ipify.org?format=json',
    usedBy: 'My connection',
  },
  {
    id: 'ms-tenant',
    name: 'Microsoft tenant (OpenID config)',
    provider: 'Microsoft Entra',
    url: `https://login.microsoftonline.com/${SAMPLE_DOMAIN}/v2.0/.well-known/openid-configuration`,
    usedBy: 'Microsoft tenant lookup',
  },
  {
    id: 'ms-realm',
    name: 'Microsoft user realm',
    provider: 'Microsoft Entra',
    url: `https://login.microsoftonline.com/getuserrealm.srf?login=user@${SAMPLE_DOMAIN}&json=1`,
    usedBy: 'Microsoft tenant lookup (federation)',
  },
  // Phase 2 candidates: confirm from the iPhone before tools depend on them.
  {
    id: 'quad9-doh',
    name: 'DNS-over-HTTPS (Quad9)',
    provider: 'Quad9',
    url: `https://dns.quad9.net:5053/dns-query?name=${SAMPLE_DOMAIN}&type=A`,
    headers: { accept: 'application/dns-json' },
    usedBy: 'DNS propagation (Phase 2 candidate)',
  },
  {
    id: 'adguard-doh',
    name: 'DNS-over-HTTPS (AdGuard)',
    provider: 'AdGuard DNS',
    url: `https://dns.adguard-dns.com/resolve?name=${SAMPLE_DOMAIN}&type=A`,
    usedBy: 'DNS propagation (Phase 2 candidate)',
  },
  {
    id: 'crtsh',
    name: 'Certificate Transparency (crt.sh)',
    provider: 'crt.sh',
    url: `https://crt.sh/?q=${SAMPLE_DOMAIN}&output=json`,
    usedBy: 'Certificate lookup (Phase 2 candidate)',
  },
  {
    id: 'statuspage',
    name: 'Status page feed (Cloudflare)',
    provider: 'Cloudflare Status',
    url: 'https://www.cloudflarestatus.com/api/v2/summary.json',
    usedBy: 'Vendor status board',
  },
  {
    id: 'statuspage-github',
    name: 'Status page feed (GitHub)',
    provider: 'GitHub Status',
    url: 'https://www.githubstatus.com/api/v2/summary.json',
    usedBy: 'Vendor status board',
  },
  {
    id: 'cf-speed',
    name: 'Speed test download',
    provider: 'Cloudflare Speed',
    url: 'https://speed.cloudflare.com/__down?bytes=1000',
    usedBy: 'Speed test (Phase 2)',
  },
];

export type Verdict = 'ok' | 'warn' | 'fail' | 'offline';

export interface ProbeResult {
  id: string;
  verdict: Verdict;
  reachable: boolean | null;
  cors: boolean | null;
  status?: number;
  ms?: number;
  sample?: string;
  finalUrl?: string;
  note?: string;
}

export interface ProbeOptions {
  fetchImpl?: typeof fetch;
  isOnline?: () => boolean;
  timeoutMs?: number;
}

const clip = (s: string, n = 160) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

export async function probe(ep: Endpoint, opts: ProbeOptions = {}): Promise<ProbeResult> {
  const t0 = performance.now();
  const ms = () => Math.round(performance.now() - t0);
  try {
    const r = await fetchText(ep.provider, ep.url, {
      headers: ep.headers,
      fetchImpl: opts.fetchImpl,
      isOnline: opts.isOnline,
      timeoutMs: opts.timeoutMs,
    });
    return {
      id: ep.id,
      verdict: 'ok',
      reachable: true,
      cors: true,
      status: r.status,
      ms: r.ms,
      sample: clip(r.data),
      finalUrl: r.finalUrl !== ep.url ? r.finalUrl : undefined,
    };
  } catch (e) {
    const err = e instanceof FetchError ? e : new FetchError('network', ep.provider, String(e));
    switch (err.kind) {
      case 'offline':
        return { id: ep.id, verdict: 'offline', reachable: null, cors: null, note: err.message };
      case 'http':
        // A readable error status still proves reachability and CORS.
        return {
          id: ep.id,
          verdict: 'warn',
          reachable: true,
          cors: true,
          status: err.status,
          ms: ms(),
          note: err.message,
        };
      case 'timeout':
      case 'aborted':
        return {
          id: ep.id,
          verdict: 'fail',
          reachable: false,
          cors: null,
          ms: ms(),
          note: err.message,
        };
      default: {
        // Distinguish "blocked by CORS" from "unreachable" with an opaque no-cors request.
        try {
          await (opts.fetchImpl ?? fetch)(ep.url, {
            mode: 'no-cors',
            cache: 'no-store',
            credentials: 'omit',
          });
          return {
            id: ep.id,
            verdict: 'warn',
            reachable: true,
            cors: false,
            ms: ms(),
            note: `${ep.provider} is reachable, but its response isn't CORS-readable from a web app.`,
          };
        } catch {
          return {
            id: ep.id,
            verdict: 'fail',
            reachable: false,
            cors: null,
            ms: ms(),
            note: `${ep.provider} is unreachable (network error, DNS failure, or blocked by a filter).`,
          };
        }
      }
    }
  }
}

export interface DeviceFacts {
  [label: string]: string;
}

export function formatReport(
  results: ProbeResult[],
  device: DeviceFacts,
  meta: { app: string; version: string; at: Date },
): string {
  const yn = (b: boolean | null) => (b === null ? '?' : b ? 'yes' : 'no');
  const lines = [
    `${meta.app} diagnostics`,
    `Version: ${meta.version}`,
    `Run at: ${meta.at.toISOString()}`,
    '',
    'LIVE SERVICES',
  ];
  for (const ep of ENDPOINTS) {
    const r = results.find((x) => x.id === ep.id);
    if (!r) {
      lines.push(`- ${ep.name}: not run`);
      continue;
    }
    lines.push(
      `- ${ep.name} [${r.verdict.toUpperCase()}] reachable=${yn(r.reachable)} cors=${yn(r.cors)} status=${r.status ?? '-'} latency=${r.ms !== undefined ? `${r.ms}ms` : '-'}`,
    );
    lines.push(`  ${ep.url}`);
    if (r.finalUrl) lines.push(`  -> ${r.finalUrl}`);
    if (r.note) lines.push(`  note: ${r.note}`);
    if (r.sample) lines.push(`  sample: ${r.sample}`);
  }
  lines.push('', 'DEVICE');
  for (const [k, v] of Object.entries(device)) lines.push(`- ${k}: ${v}`);
  return lines.join('\n');
}

export function summarise(results: ProbeResult[]): string {
  const ok = results.filter((r) => r.verdict === 'ok').length;
  return `${ok}/${results.length} services OK`;
}
