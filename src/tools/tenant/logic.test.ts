import { describe, expect, it } from 'vitest';
import {
  isNoTenantStatus,
  openIdUrl,
  parseDomainInput,
  parseOpenIdConfig,
  parseRealm,
  realmUrl,
} from './logic';

const TID = '0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b';

// Shape of a real openid-configuration response, with a made-up tenant ID.
const COMMERCIAL = {
  token_endpoint: `https://login.microsoftonline.com/${TID}/oauth2/v2.0/token`,
  authorization_endpoint: `https://login.microsoftonline.com/${TID}/oauth2/v2.0/authorize`,
  issuer: `https://login.microsoftonline.com/${TID}/v2.0`,
  tenant_region_scope: 'NA',
  cloud_instance_name: 'microsoftonline.com',
  cloud_graph_host_name: 'graph.windows.net',
  msgraph_host: 'graph.microsoft.com',
};

const GCC_HIGH = {
  token_endpoint: `https://login.microsoftonline.us/${TID.toUpperCase()}/oauth2/v2.0/token`,
  issuer: 'https://login.microsoftonline.us/{tenantid}/v2.0',
  tenant_region_scope: 'USGov',
  tenant_region_sub_scope: 'DODCON',
  cloud_instance_name: 'microsoftonline.us',
};

describe('parseDomainInput', () => {
  it('accepts domains, emails and URLs', () => {
    expect(parseDomainInput('Example.COM')).toBe('example.com');
    expect(parseDomainInput(' alex@example.com ')).toBe('example.com');
    expect(parseDomainInput('https://www.example.com/path?x=1')).toBe('www.example.com');
    expect(parseDomainInput('example.com.')).toBe('example.com');
    expect(parseDomainInput('example.onmicrosoft.com')).toBe('example.onmicrosoft.com');
  });
  it('rejects junk', () => {
    expect(parseDomainInput('')).toBeNull();
    expect(parseDomainInput('localhost')).toBeNull();
    expect(parseDomainInput('192.0.2.1')).toBeNull();
    expect(parseDomainInput('exa mple.com')).toBeNull();
    expect(parseDomainInput('-bad.example.com')).toBeNull();
  });
});

describe('URLs', () => {
  it('builds the endpoint URLs', () => {
    expect(openIdUrl('example.com')).toBe(
      'https://login.microsoftonline.com/example.com/v2.0/.well-known/openid-configuration',
    );
    expect(realmUrl('example.com')).toBe(
      'https://login.microsoftonline.com/getuserrealm.srf?login=user%40example.com&json=1',
    );
  });
});

describe('parseOpenIdConfig', () => {
  it('parses a commercial tenant', () => {
    expect(parseOpenIdConfig(COMMERCIAL)).toEqual({
      tenantId: TID,
      issuer: COMMERCIAL.issuer,
      region: 'NA',
      regionLabel: 'North America',
      subScope: null,
      subScopeLabel: null,
      cloudInstance: 'microsoftonline.com',
      cloudLabel: 'Commercial (worldwide)',
    });
  });

  it('falls back to token_endpoint and labels GCC High', () => {
    const t = parseOpenIdConfig(GCC_HIGH)!;
    expect(t.tenantId).toBe(TID);
    expect(t.regionLabel).toBe('US Government');
    expect(t.subScopeLabel).toBe('US Government GCC High');
    expect(t.cloudLabel).toBe('US Government (GCC High / DoD)');
  });

  it('labels GCC (moderate) and unknown clouds', () => {
    const t = parseOpenIdConfig({
      ...COMMERCIAL,
      tenant_region_sub_scope: 'GCC',
      cloud_instance_name: 'example.cloud',
    })!;
    expect(t.subScopeLabel).toMatch(/GCC/);
    expect(t.cloudLabel).toBe('Other / sovereign cloud');
  });

  it('returns null without a tenant ID', () => {
    expect(parseOpenIdConfig({ issuer: 'https://example.com' })).toBeNull();
    expect(parseOpenIdConfig(null)).toBeNull();
    expect(parseOpenIdConfig('x')).toBeNull();
  });

  it('treats 400/404 as no tenant', () => {
    expect(isNoTenantStatus(400)).toBe(true);
    expect(isNoTenantStatus(404)).toBe(true);
    expect(isNoTenantStatus(500)).toBe(false);
    expect(isNoTenantStatus(undefined)).toBe(false);
  });
});

describe('parseRealm', () => {
  it('managed', () => {
    const r = parseRealm({
      State: 4,
      UserState: 1,
      Login: 'user@example.com',
      NameSpaceType: 'Managed',
      DomainName: 'example.com',
      FederationBrandName: 'Example Ltd',
      CloudInstanceName: 'microsoftonline.com',
    })!;
    expect(r.namespaceType).toBe('Managed');
    expect(r.meaning).toMatch(/Cloud authentication/);
    expect(r.brandName).toBe('Example Ltd');
    expect(r.idpHost).toBeNull();
  });

  it('federated shows the IdP host', () => {
    const r = parseRealm({
      NameSpaceType: 'Federated',
      AuthURL:
        'https://sts.example.com/adfs/ls/?username=user%40example.com&wa=wsignin1.0&wtrealm=urn%3afederation%3aMicrosoftOnline',
      FederationBrandName: 'Example',
    })!;
    expect(r.idpHost).toBe('sts.example.com');
    expect(r.meaning).toMatch(/Federated/);
  });

  it('unknown and invalid', () => {
    expect(parseRealm({ NameSpaceType: 'Unknown' })!.meaning).toMatch(/Not a Microsoft 365/);
    expect(parseRealm({ NameSpaceType: 'Federated', AuthURL: 'not a url' })!.idpHost).toBeNull();
    expect(parseRealm({})).toBeNull();
    expect(parseRealm(undefined)).toBeNull();
  });
});
