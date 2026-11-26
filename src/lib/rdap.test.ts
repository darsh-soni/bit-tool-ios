import { describe, expect, it } from 'vitest';
import { rdapUrl, summariseRdap } from './rdap';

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
