import { describe, expect, it } from 'vitest';
import { rdapUrl, registryHost, summariseRdap } from './rdap';

describe('rdap', () => {
  it('builds URLs', () => {
    expect(rdapUrl('domain', 'example.com')).toBe('https://rdap.org/domain/example.com');
    expect(rdapUrl('ip', '2001:db8::1')).toBe('https://rdap.org/ip/2001%3Adb8%3A%3A1');
  });

  it('summarises a domain response', () => {
    const s = summariseRdap({
      ldhName: 'EXAMPLE.COM',
      status: ['client transfer prohibited'],
      events: [
        { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
        { eventAction: 'expiration', eventDate: '2030-08-13T04:00:00Z' },
      ],
      nameservers: [{ ldhName: 'A.IANA-SERVERS.NET' }],
      entities: [
        {
          roles: ['registrar'],
          vcardArray: [
            'vcard',
            [
              ['version', {}, 'text', '4.0'],
              ['fn', {}, 'text', 'Example Registrar'],
            ],
          ],
        },
      ],
    });
    expect(s).toMatchObject({
      name: 'example.com',
      registrar: 'Example Registrar',
      registered: '1995-08-14T04:00:00Z',
      expires: '2030-08-13T04:00:00Z',
      nameservers: ['a.iana-servers.net'],
      status: ['client transfer prohibited'],
    });
  });

  it('summarises an IP network and finds nested entities', () => {
    const s = summariseRdap({
      handle: 'NET-192-0-2-0-1',
      startAddress: '192.0.2.0',
      endAddress: '192.0.2.255',
      country: 'US',
      entities: [
        {
          roles: ['abuse'],
          entities: [
            { roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', 'Example Org']]] },
          ],
        },
      ],
    });
    expect(s.range).toBe('192.0.2.0 – 192.0.2.255');
    expect(s.org).toBe('Example Org');
    expect(s.country).toBe('US');
  });

  it('tolerates junk', () => {
    expect(summariseRdap(undefined).nameservers).toEqual([]);
  });
});

describe('rdap extensions', () => {
  it('reads ARIN origin AS, cidr0, net name, abuse email and kind=org fallback', () => {
    const s = summariseRdap({
      handle: 'NET-198-51-100-0-1',
      name: 'EXAMPLE-NET',
      startAddress: '198.51.100.0',
      endAddress: '198.51.100.255',
      arin_originas0_originautnums: [64496, '64497', 'x'],
      cidr0_cidrs: [{ v4prefix: '198.51.100.0', length: 24 }],
      entities: [
        {
          roles: ['abuse'],
          vcardArray: [
            'vcard',
            [
              ['fn', {}, 'text', 'Abuse desk'],
              ['kind', {}, 'text', 'org'],
              ['email', {}, 'text', 'abuse@example.net'],
            ],
          ],
        },
        {
          roles: ['administrative'],
          vcardArray: [
            'vcard',
            [
              ['fn', {}, 'text', 'Example ISP Ltd'],
              ['kind', {}, 'text', 'org'],
            ],
          ],
        },
      ],
    });
    expect(s.asns).toEqual([64496, 64497]);
    expect(s.cidrs).toEqual(['198.51.100.0/24']);
    expect(s.netName).toBe('EXAMPLE-NET');
    expect(s.abuseEmail).toBe('abuse@example.net');
    expect(s.org).toBe('Example ISP Ltd');
  });

  it('leaves ASN undefined when the registry does not provide it', () => {
    const s = summariseRdap({ startAddress: '2001:db8::', endAddress: '2001:db8::ffff' });
    expect(s.asns).toBeUndefined();
    expect(s.cidrs).toBeUndefined();
  });

  it('reads DNSSEC and registrar IANA ID for domains', () => {
    const s = summariseRdap({
      ldhName: 'example.com',
      secureDNS: { delegationSigned: false },
      entities: [
        { roles: ['registrar'], publicIds: [{ type: 'IANA Registrar ID', identifier: '376' }] },
      ],
    });
    expect(s.dnssec).toBe(false);
    expect(s.registrarId).toBe('376');
    expect(s.netName).toBeUndefined();
    expect(summariseRdap({}).dnssec).toBeUndefined();
  });

  it('names the registry host', () => {
    expect(registryHost('https://rdap.verisign.com/com/v1/domain/example.com')).toBe(
      'rdap.verisign.com',
    );
    expect(registryHost('nope')).toBe('rdap.org');
  });
});
