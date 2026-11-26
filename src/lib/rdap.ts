import { fetchJson, type FetchOptions, type FetchResult } from './fetcher';

export const RDAP_PROVIDER = 'rdap.org';
export const rdapUrl = (kind: 'domain' | 'ip', q: string) =>
  `https://rdap.org/${kind}/${encodeURIComponent(q)}`;

interface RdapEntity {
  roles?: string[];
  vcardArray?: [string, [string, unknown, string, unknown][]];
  entities?: RdapEntity[];
  handle?: string;
}
interface RdapEvent {
  eventAction?: string;
  eventDate?: string;
}
interface RdapRaw {
  ldhName?: string;
  name?: string;
  handle?: string;
  status?: string[];
  events?: RdapEvent[];
  nameservers?: { ldhName?: string }[];
  entities?: RdapEntity[];
  startAddress?: string;
  endAddress?: string;
  country?: string;
}

export interface RdapSummary {
  name: string;
  registrar?: string;
  registered?: string;
  expires?: string;
  updated?: string;
  nameservers: string[];
  status: string[];
  /** IP networks only. */
  range?: string;
  org?: string;
  country?: string;
}

function vcardFn(e: RdapEntity): string | undefined {
  const fn = e.vcardArray?.[1]?.find((p) => p[0] === 'fn');
  return typeof fn?.[3] === 'string' && fn[3] ? fn[3] : undefined;
}

function findRole(entities: RdapEntity[] | undefined, role: string): RdapEntity | undefined {
  for (const e of entities ?? []) {
    if (e.roles?.includes(role)) return e;
    const nested = findRole(e.entities, role);
    if (nested) return nested;
  }
  return undefined;
}

export function summariseRdap(raw: unknown): RdapSummary {
  const r = (raw ?? {}) as RdapRaw;
  const ev = (action: string) => r.events?.find((e) => e.eventAction === action)?.eventDate;
  const registrar = findRole(r.entities, 'registrar');
  const registrant = findRole(r.entities, 'registrant');
  return {
    name: (r.ldhName ?? r.name ?? r.handle ?? '').toLowerCase(),
    registrar: registrar ? vcardFn(registrar) : undefined,
    registered: ev('registration'),
    expires: ev('expiration'),
    updated: ev('last changed'),
    nameservers: (r.nameservers ?? []).map((n) => (n.ldhName ?? '').toLowerCase()).filter(Boolean),
    status: r.status ?? [],
    range: r.startAddress && r.endAddress ? `${r.startAddress} – ${r.endAddress}` : undefined,
    org: registrant ? vcardFn(registrant) : undefined,
    country: r.country,
  };
}

export async function rdapLookup(
  kind: 'domain' | 'ip',
  q: string,
  opts: FetchOptions = {},
): Promise<FetchResult<RdapSummary>> {
  const res = await fetchJson<unknown>(RDAP_PROVIDER, rdapUrl(kind, q), {
    ...opts,
    headers: { accept: 'application/rdap+json, application/json' },
  });
  return { ...res, data: summariseRdap(res.data) };
}
