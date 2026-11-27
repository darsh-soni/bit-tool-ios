import { describe, expect, it } from 'vitest';
import fixture from './fixtures/crtsh-example.json';
import {
  certDomain,
  certExpiry,
  crtJsonUrl,
  crtPageUrl,
  exportRows,
  isNotYetValid,
  isValidNow,
  parseCrtSh,
  shortIssuer,
  utc,
} from './logic';

const NOW = new Date('2026-11-27T12:00:00Z');

describe('inputs and URLs', () => {
  it('certDomain', () => {
    expect(certDomain(' Example.COM ')).toBe('example.com');
    expect(certDomain('https://www.example.com/login')).toBe('www.example.com');
    expect(certDomain('user@example.org')).toBe('example.org');
    expect(certDomain('*.example.com')).toBe('example.com');
    expect(certDomain('nope')).toBeNull();
  });
  it('builds crt.sh URLs, encoding the %. wildcard', () => {
    expect(crtJsonUrl('example.com', false)).toBe('https://crt.sh/?q=example.com&output=json');
    expect(crtJsonUrl('example.com', true)).toBe('https://crt.sh/?q=%25.example.com&output=json');
    expect(crtPageUrl('example.com', true)).toBe('https://crt.sh/?q=%25.example.com');
  });
});

describe('helpers', () => {
  it('utc', () => {
    expect(utc('2026-11-01T09:00:00')).toBe('2026-11-01T09:00:00Z');
    expect(utc('2026-11-01T09:00:00Z')).toBe('2026-11-01T09:00:00Z');
    expect(utc('2026-11-01T09:00:00+00:00')).toBe('2026-11-01T09:00:00+00:00');
  });
  it('shortIssuer', () => {
    expect(shortIssuer("C=US, O=Let's Encrypt, CN=R11")).toBe("Let's Encrypt R11");
    expect(shortIssuer('C=US, O=DigiCert Inc, CN=DigiCert Global G2 TLS RSA SHA256 2020 CA1')).toBe(
      'DigiCert Inc DigiCert Global G2 TLS RSA SHA256 2020 CA1',
    );
    expect(shortIssuer('C=US, O=Example CA, CN=Example CA')).toBe('Example CA');
    expect(shortIssuer('C=GB, O="Sectigo, Limited", CN=Sectigo RSA DV')).toBe(
      'Sectigo, Limited Sectigo RSA DV',
    );
    expect(shortIssuer('CN=Only')).toBe('Only');
  });
});

describe('parseCrtSh', () => {
  const certs = parseCrtSh(fixture);

  it('de-duplicates precertificate + leaf by serial, skips broken rows', () => {
    expect(certs).toHaveLength(4);
    const le = certs[0]!;
    expect(le.serial).toBe('4a1b2c3d4e5f6');
    expect(le.ids).toEqual([1001, 1002]);
    expect(le.sans).toEqual(['example.com', 'www.example.com']);
  });

  it('newest first, with parsed fields', () => {
    expect(certs.map((c) => c.commonName)).toEqual([
      'example.com',
      'mail.example.com',
      '*.example.com',
      'legacy.example.com',
    ]);
    expect(certs[0]).toMatchObject({
      issuer: "Let's Encrypt R11",
      notBefore: '2026-11-01T09:00:00Z',
      notAfter: '2027-01-30T09:00:00Z',
    });
  });

  it('valid now and days left', () => {
    const valid = certs.filter((c) => isValidNow(c, NOW)).map((c) => c.commonName);
    expect(valid).toEqual(['example.com', 'mail.example.com']);
    expect(certExpiry(certs[0]!, NOW)).toMatchObject({ status: 'ok', days: 63 });
    expect(certExpiry(certs[1]!, NOW)).toMatchObject({ status: 'warn', days: 16 });
    expect(certExpiry(certs[2]!, NOW)).toMatchObject({ status: 'fail' });
    expect(isNotYetValid(certs[0]!, new Date('2026-10-01T00:00:00Z'))).toBe(true);
  });

  it('empty array and bad responses', () => {
    expect(parseCrtSh([])).toEqual([]);
    expect(() => parseCrtSh({ error: 'x' })).toThrow(/unexpected/);
  });

  it('exports one line per certificate', () => {
    const rows = exportRows(certs.slice(0, 2), NOW);
    expect(rows[0]).toEqual([
      'example.com',
      "Let's Encrypt R11, 2026-11-01 → 2027-01-30 (63 days left), serial 4a1b2c3d4e5f6, SANs: example.com www.example.com",
    ]);
    expect(rows[1]![1]).toContain('16 days left');
    expect(rows[1]![1]).not.toContain('SANs');
  });
});
