/**
 * Reachability / allowlist test: timed HTTPS (TCP 443) probes to lists of public vendor hosts.
 *
 * A web page can't ping, open raw TCP ports or send UDP. What it can do is load
 * https://host/ in `no-cors` mode: the response is opaque (we can't read it), but if the
 * promise resolves, DNS, TCP 443 and TLS all worked. A TypeError means it was blocked,
 * unreachable, failed DNS or TLS, or the server refused cross-site loading.
 *
 * This deliberately bypasses fetcher.ts (which needs readable CORS responses); the fetch is
 * injectable for tests.
 */
import { isIPv4, isIPv6, normaliseDomain } from '../../lib/detect';

export interface BuiltInList {
  id: string;
  name: string;
  /** Vendor documentation the hosts come from. */
  source: string;
  note?: string;
  hosts: string[];
}

/**
 * Curated from vendors' published allowlist docs. Only concrete host names (wildcards such
 * as *.sharepoint.com can't be probed without a tenant name). Never add client hosts here.
 */
export const BUILT_IN_LISTS: BuiltInList[] = [
  {
    id: 'm365',
    name: 'Microsoft 365 core',
    // source: https://learn.microsoft.com/en-us/microsoft-365/enterprise/urls-and-ip-address-ranges
    source: 'https://learn.microsoft.com/en-us/microsoft-365/enterprise/urls-and-ip-address-ranges',
    note: "SharePoint and OneDrive use <tenant>.sharepoint.com; add yours as a custom list. A few hosts are not yet re-checked against Microsoft's current list.",
    hosts: [
      'login.microsoftonline.com', // ID 56, Microsoft 365 Common
      'login.microsoft.com', // ID 56
      'graph.microsoft.com', // ID 56
      'outlook.office365.com', // ID 1, Exchange Online
      'outlook.office.com', // ID 1
      'www.office.com', // ID 46 (*.office.com)
      'admin.microsoft.com', // Microsoft 365 admin center
      'www.microsoft365.com', // verify: ID 46/47 *.microsoft365.com
      'aadcdn.msftauth.net', // verify: ID 125, sign-in page assets
      'enterpriseregistration.windows.net', // verify: ID 59, device registration
    ],
  },
  {
    id: 'teams',
    name: 'Microsoft Teams',
    // source: https://learn.microsoft.com/en-us/microsoft-365/enterprise/urls-and-ip-address-ranges (ID 12)
    source:
      'https://learn.microsoft.com/en-us/microsoft-365/enterprise/urls-and-ip-address-ranges#microsoft-teams',
    note: "Teams media also needs UDP 3478–3481, which a web app cannot test. Not yet re-checked against Microsoft's current list. Teams media also needs UDP 3478–3481, which a web app can't test.",
    hosts: [
      'teams.microsoft.com', // ID 12
      'teams.cloud.microsoft', // ID 12
      'statics.teams.cdn.office.net', // verify: ID 12/ *.cdn.office.net
      'presence.teams.microsoft.com', // verify: *.teams.microsoft.com
      'login.microsoftonline.com', // ID 56, sign-in
    ],
  },
  {
    id: 'datto',
    name: 'Datto RMM (Concord)',
    // source: https://rmm.datto.com/help/en/Content/1INTRODUCTION/Requirements/AllowListRequirements.htm
    source:
      'https://rmm.datto.com/help/en/Content/1INTRODUCTION/Requirements/AllowListRequirements.htm',
    note: "Host names depend on your Datto RMM platform (Concord, Pinotage, Merlot…). Copy this list as a custom list and change the prefix if yours differs. Unconfirmed: Concord platform host names from an unofficial copy of Datto's allowlist. Check your platform in Datto's docs.",
    hosts: [
      // verify: Concord platform names taken from a mirror of Datto's allowlist page.
      'concord.centrastage.net',
      'concord.rmm.datto.com',
      'concord-agent.centrastage.net',
      'concord-agent-comms.centrastage.net',
      'concord-monitoring.centrastage.net',
      'concord-audit.centrastage.net',
      'concord-realtime.centrastage.net',
    ],
  },
  {
    id: 'addigy',
    name: 'Addigy',
    // source: https://support.addigy.com/hc/articles/4403549696275 (agent needs *.addigy.com on 443)
    source: 'https://support.addigy.com/hc/articles/4403549696275',
    note: 'Addigy documents *.addigy.com on 443 for the agent; the admin console also uses port 2053 and 40000–40199, which a web app cannot test. Partly confirmed: Addigy documents *.addigy.com on 443; these specific hosts come from third-party lists.',
    hosts: [
      'app.addigy.com', // verify: listed in third-party allowlists
      'prod.addigy.com', // verify
      'api.addigy.com', // verify
      'agent-service-prod.addigy.com', // verify
    ],
  },
  {
    id: 'inky',
    name: 'INKY',
    // verify: no public INKY firewall host list found; hosts from INKY's product domains.
    source: 'https://help.inky.com/',
    note: "Unconfirmed: INKY doesn't publish a firewall host list. These are INKY product domains, not an official allowlist.",
    hosts: [
      'www.inky.com', // verify
      'app.inkyphishfence.com', // verify
      'shared.outlook.inky.com', // verify: Outlook add-in
    ],
  },
];

export type HostCheck = { ok: true; host: string } | { ok: false; error: string };

/** Validate one host: a public DNS name, no scheme path, port or wildcard. */
export function validateHost(input: string): HostCheck {
  let s = input.trim();
  if (!s) return { ok: false, error: 'Empty' };
  s = s.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  if (s.startsWith('*')) return { ok: false, error: 'Wildcards can’t be tested; use a real host' };
  if (/[/?#]/.test(s)) return { ok: false, error: 'Host names only, no paths' };
  if (/:\d+$/.test(s) && !isIPv6(s))
    return { ok: false, error: 'Only HTTPS port 443 can be tested; leave the port off' };
  if (isIPv4(s) || isIPv6(s.replace(/^\[|\]$/g, '')))
    return { ok: false, error: 'Use a host name; HTTPS to a bare IP fails the certificate check' };
  const host = normaliseDomain(s);
  if (!host) return { ok: false, error: 'Not a valid host name' };
  return { ok: true, host };
}

export interface ParsedHosts {
  hosts: string[];
  errors: { line: string; error: string }[];
}

/** One host per line (commas and spaces also split); dedupes; reports bad lines. */
export function parseHostList(text: string): ParsedHosts {
  const hosts: string[] = [];
  const errors: ParsedHosts['errors'] = [];
  for (const raw of text.split(/[\n,;\s]+/)) {
    if (!raw.trim()) continue;
    const r = validateHost(raw);
    if (!r.ok) errors.push({ line: raw.trim(), error: r.error });
    else if (!hosts.includes(r.host)) hosts.push(r.host);
  }
  return { hosts, errors };
}

export const PROBE_TIMEOUT_MS = 8000;

export type ProbeResult =
  | { host: string; status: 'ok'; ms: number }
  | { host: string; status: 'blocked' | 'timeout'; ms: number; error: string };

export interface ProbeOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  signal?: AbortSignal;
  now?: () => number;
}

/** Thrown when the whole run is cancelled (not a per-host result). */
export class ProbeAborted extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'ProbeAborted';
  }
}

export async function probe(host: string, opts: ProbeOptions = {}): Promise<ProbeResult> {
  const now = opts.now ?? (() => performance.now());
  const timeoutMs = opts.timeoutMs ?? PROBE_TIMEOUT_MS;
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const onAbort = () => ctrl.abort();
  if (opts.signal?.aborted) ctrl.abort();
  else opts.signal?.addEventListener('abort', onAbort, { once: true });
  const t0 = now();
  try {
    await (opts.fetchImpl ?? fetch)(`https://${host}/`, {
      mode: 'no-cors',
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: ctrl.signal,
    });
    return { host, status: 'ok', ms: Math.round(now() - t0) };
  } catch {
    const ms = Math.round(now() - t0);
    if (timedOut)
      return {
        host,
        status: 'timeout',
        ms,
        error: `No answer within ${Math.round(timeoutMs / 1000)} s`,
      };
    if (opts.signal?.aborted) throw new ProbeAborted();
    return {
      host,
      status: 'blocked',
      ms,
      error: 'Blocked or unreachable (DNS, firewall, TLS inspection or the server refused)',
    };
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

/** Run tasks with at most `limit` at once; results keep input order. */
export async function runPool<T, R>(
  items: T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
  onResult?: (r: R, index: number) => void,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      const r = await task(items[i]!, i);
      out[i] = r;
      onResult?.(r, i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export const CONCURRENCY = 6;

export function summarise(results: ProbeResult[]): {
  reachable: number;
  total: number;
  text: string;
} {
  const reachable = results.filter((r) => r.status === 'ok').length;
  return { reachable, total: results.length, text: `${reachable}/${results.length} reachable` };
}

export function exportRows(results: ProbeResult[]): [string, string][] {
  return results.map((r) => [
    r.host,
    r.status === 'ok'
      ? `Reachable (HTTPS 443, ${r.ms} ms)`
      : `${r.status.toUpperCase()}: ${r.error}`,
  ]);
}

/** Custom list ids are "c<dexie id>"; built-ins use their string id. */
export const customListId = (id: number) => `c${id}`;
export const parseCustomListId = (s: string): number | null => {
  const m = /^c(\d+)$/.exec(s);
  return m ? Number(m[1]) : null;
};
