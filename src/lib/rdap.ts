import { fetchJson, type FetchOptions, type FetchResult } from './fetcher';

export const RDAP_PROVIDER = 'rdap.org';
export const rdapUrl = (kind: 'domain' | 'ip', q: string) =>
  `https://rdap.org/${kind}/${encodeURIComponent(q)}`;

interface RdapEntity {
  roles?: string[];
  publicIds?: { type?: string; identifier?: string }[];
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
  type?: string;
  secureDNS?: { delegationSigned?: boolean };
  arin_originas0_originautnums?: unknown;
  cidr0_cidrs?: { v4prefix?: string; v6prefix?: string; length?: number }[];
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
  /** IP networks: the registry's network name (e.g. NET-EXAMPLE-1), as published. */
  netName?: string;
  /** IP networks: CIDR blocks, when the registry includes the cidr0 extension. */
  cidrs?: string[];
  /** Origin AS numbers, when the registry includes them (ARIN's originas0 extension). */
  asns?: number[];
  /** Registrar's IANA ID (domains). */
  registrarId?: string;
  /** Abuse contact email. */
  abuseEmail?: string;
  /** secureDNS.delegationSigned, when present. */
  dnssec?: boolean;
}

function vcardFn(e: RdapEntity): string | undefined {
  const fn = e.vcardArray?.[1]?.find((p) => p[0] === 'fn');
  return typeof fn?.[3] === 'string' && fn[3] ? fn[3] : undefined;
}

function vcardEmail(e: RdapEntity): string | undefined {
  const em = e.vcardArray?.[1]?.find((p) => p[0] === 'email');
  return typeof em?.[3] === 'string' && em[3] ? em[3] : undefined;
}

function vcardKind(e: RdapEntity): string | undefined {
  const k = e.vcardArray?.[1]?.find((p) => p[0] === 'kind');
  return typeof k?.[3] === 'string' ? k[3] : undefined;
}

function findKindOrg(entities: RdapEntity[] | undefined): RdapEntity | undefined {
  for (const e of entities ?? []) {
    if (vcardKind(e) === 'org' && vcardFn(e) && !e.roles?.includes('abuse')) return e;
    const nested = findKindOrg(e.entities);
    if (nested) return nested;
  }
  return undefined;
}

function asnList(v: unknown): number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return out.length ? out : undefined;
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
  const orgEntity = registrant && vcardFn(registrant) ? registrant : findKindOrg(r.entities);
  const abuse = findRole(r.entities, 'abuse');
  const isIp = !!(r.startAddress && r.endAddress);
  const cidrs = (r.cidr0_cidrs ?? [])
    .map((c) => {
      const p = c.v4prefix ?? c.v6prefix;
      return p && typeof c.length === 'number' ? `${p}/${c.length}` : '';
    })
    .filter(Boolean);
  return {
    name: (r.ldhName ?? r.name ?? r.handle ?? '').toLowerCase(),
    registrar: registrar ? vcardFn(registrar) : undefined,
    registered: ev('registration'),
    expires: ev('expiration'),
    updated: ev('last changed'),
    nameservers: (r.nameservers ?? []).map((n) => (n.ldhName ?? '').toLowerCase()).filter(Boolean),
    status: r.status ?? [],
    range: r.startAddress && r.endAddress ? `${r.startAddress} – ${r.endAddress}` : undefined,
    org: orgEntity ? vcardFn(orgEntity) : undefined,
    country: r.country,
    netName: isIp ? r.name : undefined,
    cidrs: cidrs.length ? cidrs : undefined,
    asns: asnList(r.arin_originas0_originautnums),
    registrarId: registrar?.publicIds?.find((p) => /iana/i.test(p.type ?? ''))?.identifier,
    abuseEmail: abuse ? vcardEmail(abuse) : undefined,
    dnssec:
      typeof r.secureDNS?.delegationSigned === 'boolean' ? r.secureDNS.delegationSigned : undefined,
  };
}

/** Host of the registry that actually answered (rdap.org redirects to it). */
export function registryHost(finalUrl: string): string {
  try {
    return new URL(finalUrl).host;
  } catch {
    return RDAP_PROVIDER;
  }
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
