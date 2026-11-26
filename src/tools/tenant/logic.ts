/** Microsoft Entra tenant lookup: URL building and pure parsing of the public endpoints. */

export const PROVIDER = 'Microsoft Entra';

const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/;
const GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Accept a domain, an email address or a URL; return the lower-case domain or null. */
export function parseDomainInput(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  if (s.includes('@')) s = s.slice(s.lastIndexOf('@') + 1);
  s = s.split(/[/?#:]/)[0]!.replace(/\.$/, '');
  return DOMAIN_RE.test(s) ? s : null;
}

export const openIdUrl = (domain: string) =>
  `https://login.microsoftonline.com/${encodeURIComponent(domain)}/v2.0/.well-known/openid-configuration`;

export const realmUrl = (domain: string) =>
  `https://login.microsoftonline.com/getuserrealm.srf?login=${encodeURIComponent(`user@${domain}`)}&json=1`;

export interface TenantInfo {
  tenantId: string;
  issuer: string;
  region: string | null;
  regionLabel: string | null;
  subScope: string | null;
  subScopeLabel: string | null;
  cloudInstance: string | null;
  cloudLabel: string | null;
}

/** tenant_region_scope values. <!-- verify --> */
const REGIONS: Record<string, string> = {
  NA: 'North America',
  EU: 'Europe',
  AS: 'Asia Pacific',
  OC: 'Oceania',
  AF: 'Africa',
  SA: 'South America',
  WW: 'Worldwide',
  JP: 'Japan',
  USGOV: 'US Government',
  USG: 'US Government',
};

/** tenant_region_sub_scope values. <!-- verify --> */
const SUB_SCOPES: Record<string, string> = {
  GCC: 'US Government Community Cloud (GCC)',
  DOD: 'US Government DoD',
  DODCON: 'US Government GCC High',
};

/** cloud_instance_name values. <!-- verify --> */
const CLOUDS: Record<string, string> = {
  'microsoftonline.com': 'Commercial (worldwide)',
  'microsoftonline.us': 'US Government (GCC High / DoD)',
  'partner.microsoftonline.cn': 'China (operated by 21Vianet)',
  'microsoftonline.de': 'Germany (legacy)',
};

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Parse the OpenID configuration document. Returns null if no tenant ID can be found. */
export function parseOpenIdConfig(json: unknown): TenantInfo | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as Record<string, unknown>;
  const issuer = str(o.issuer) ?? '';
  const id =
    GUID_RE.exec(issuer)?.[0] ??
    GUID_RE.exec(str(o.token_endpoint) ?? '')?.[0] ??
    GUID_RE.exec(str(o.authorization_endpoint) ?? '')?.[0];
  if (!id) return null;
  const region = str(o.tenant_region_scope);
  const subScope = str(o.tenant_region_sub_scope);
  const cloud = str(o.cloud_instance_name);
  return {
    tenantId: id.toLowerCase(),
    issuer,
    region,
    regionLabel: region ? (REGIONS[region.toUpperCase()] ?? null) : null,
    subScope,
    subScopeLabel: subScope ? (SUB_SCOPES[subScope.toUpperCase()] ?? null) : null,
    cloudInstance: cloud,
    cloudLabel: cloud ? (CLOUDS[cloud.toLowerCase()] ?? 'Other / sovereign cloud') : null,
  };
}

/** login.microsoftonline.com answers 400 (AADSTS90002) for unknown tenants; 404 is treated alike. */
export const isNoTenantStatus = (status: number | undefined) => status === 400 || status === 404;

export interface RealmInfo {
  namespaceType: 'Managed' | 'Federated' | 'Unknown' | string;
  meaning: string;
  brandName: string | null;
  authUrl: string | null;
  idpHost: string | null;
  cloudInstance: string | null;
}

export function parseRealm(json: unknown): RealmInfo | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as Record<string, unknown>;
  const ns = str(o.NameSpaceType);
  if (!ns) return null;
  const authUrl = str(o.AuthURL);
  let idpHost: string | null = null;
  if (authUrl) {
    try {
      idpHost = new URL(authUrl).host;
    } catch {
      idpHost = null;
    }
  }
  const meaning =
    ns === 'Managed'
      ? 'Cloud authentication: passwords are checked by Entra (cloud-only, password hash sync or pass-through).'
      : ns === 'Federated'
        ? 'Federated: sign-in is sent to another identity provider (AD FS, Okta, Ping…).'
        : ns === 'Unknown'
          ? 'Not a Microsoft 365 / Entra domain (unverified or unknown).'
          : 'Unrecognized namespace type.';
  return {
    namespaceType: ns,
    meaning,
    brandName: str(o.FederationBrandName),
    authUrl,
    idpHost,
    cloudInstance: str(o.CloudInstanceName),
  };
}
