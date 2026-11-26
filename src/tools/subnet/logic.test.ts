import { describe, expect, it } from 'vitest';
import {
  addressKind,
  calc4,
  calc6,
  contains4,
  contains6,
  defaultPrefix,
  intToIp,
  ipToInt,
  parseInput,
  parsePrefix,
  prefixToMask,
  prefixToWildcard,
} from './logic';

describe('mask / wildcard / prefix conversions, every prefix', () => {
  for (let p = 0; p <= 32; p++) {
    it(`/${p} round-trips through mask and wildcard`, () => {
      const mask = prefixToMask(p);
      const wc = prefixToWildcard(p);
      expect(parsePrefix(`/${p}`)).toBe(p);
      expect(parsePrefix(String(p))).toBe(p);
      expect(parsePrefix(mask)).toBe(p);
      // 0.0.0.0 and 255.255.255.255 are both masks, so they win over wildcard readings.
      if (p !== 0 && p !== 32) expect(parsePrefix(wc)).toBe(p);
      const m = ipToInt(mask.split('.').map(Number));
      const w = ipToInt(wc.split('.').map(Number));
      expect((m ^ w) >>> 0).toBe(0xffffffff);
    });
  }
  it('known values', () => {
    expect(prefixToMask(24)).toBe('255.255.255.0');
    expect(prefixToMask(0)).toBe('0.0.0.0');
    expect(prefixToMask(32)).toBe('255.255.255.255');
    expect(prefixToMask(19)).toBe('255.255.224.0');
    expect(prefixToWildcard(22)).toBe('0.0.3.255');
  });
  it('rejects junk', () => {
    for (const s of ['33', '/40', '255.0.255.0', '0.255.0.255', 'abc', '', '1.2.3'])
      expect(parsePrefix(s)).toBeNull();
  });
});

describe('calc4', () => {
  it('/24', () => {
    expect(calc4('192.168.1.130', 24)).toMatchObject({
      cidr: '192.168.1.0/24',
      network: '192.168.1.0',
      broadcast: '192.168.1.255',
      firstUsable: '192.168.1.1',
      lastUsable: '192.168.1.254',
      usable: 254,
      total: 256,
      mask: '255.255.255.0',
      wildcard: '0.0.0.255',
      kind: 'Private (RFC 1918)',
    });
  });
  it('/30', () => {
    expect(calc4('10.0.0.6', 30)).toMatchObject({
      network: '10.0.0.4',
      broadcast: '10.0.0.7',
      firstUsable: '10.0.0.5',
      lastUsable: '10.0.0.6',
      usable: 2,
    });
  });
  it('/31 per RFC 3021', () => {
    const r = calc4('10.0.0.7', 31)!;
    expect(r).toMatchObject({
      network: '10.0.0.6',
      broadcast: null,
      firstUsable: '10.0.0.6',
      lastUsable: '10.0.0.7',
      usable: 2,
      total: 2,
    });
    expect(r.note).toMatch(/RFC 3021/);
  });
  it('/32', () => {
    expect(calc4('203.0.113.9', 32)).toMatchObject({
      network: '203.0.113.9',
      broadcast: null,
      firstUsable: '203.0.113.9',
      lastUsable: '203.0.113.9',
      usable: 1,
      total: 1,
      kind: 'Documentation',
    });
  });
  it('/0', () => {
    expect(calc4('8.8.8.8', 0)).toMatchObject({
      network: '0.0.0.0',
      broadcast: '255.255.255.255',
      usable: 4294967294,
      total: 4294967296,
    });
  });
  it('odd prefixes', () => {
    expect(calc4('172.20.77.1', 12)).toMatchObject({
      network: '172.16.0.0',
      broadcast: '172.31.255.255',
      usable: 1048574,
    });
    expect(calc4('10.10.10.10', 21)).toMatchObject({
      network: '10.10.8.0',
      broadcast: '10.10.15.255',
      usable: 2046,
    });
  });
  it('every prefix: hosts and boundaries are consistent', () => {
    for (let p = 0; p <= 32; p++) {
      const r = calc4('198.51.100.77', p)!;
      expect(r.total).toBe(2 ** (32 - p));
      expect(r.usable).toBe(p === 32 ? 1 : p === 31 ? 2 : r.total - 2);
      expect(contains4(r.network, p, r.firstUsable)).toBe(true);
      expect(contains4(r.network, p, r.lastUsable)).toBe(true);
      expect(
        ipToInt(r.lastUsable.split('.').map(Number)) >=
          ipToInt(r.firstUsable.split('.').map(Number)),
      ).toBe(true);
    }
  });
  it('rejects bad input', () => {
    expect(calc4('300.1.1.1', 24)).toBeNull();
    expect(calc4('1.1.1.1', 33)).toBeNull();
    expect(calc4('1.1.1.1', 2.5)).toBeNull();
  });
});

describe('contains4', () => {
  it('membership at the edges', () => {
    expect(contains4('192.168.1.0', 24, '192.168.1.255')).toBe(true);
    expect(contains4('192.168.1.0', 24, '192.168.2.0')).toBe(false);
    expect(contains4('10.0.0.0', 8, '10.255.255.255')).toBe(true);
    expect(contains4('10.0.0.0', 0, '1.2.3.4')).toBe(true);
    expect(contains4('10.0.0.1', 32, '10.0.0.2')).toBe(false);
    expect(contains4('10.0.0.0', 8, 'nope')).toBeNull();
  });
});

describe('addressKind', () => {
  const k = (s: string) => addressKind(ipToInt(s.split('.').map(Number)));
  it.each([
    ['10.1.2.3', 'Private (RFC 1918)'],
    ['172.15.255.255', 'Public'],
    ['172.16.0.0', 'Private (RFC 1918)'],
    ['172.31.255.255', 'Private (RFC 1918)'],
    ['172.32.0.0', 'Public'],
    ['192.168.0.1', 'Private (RFC 1918)'],
    ['100.64.0.1', 'Shared / CGNAT (RFC 6598)'],
    ['100.128.0.1', 'Public'],
    ['127.0.0.1', 'Loopback'],
    ['169.254.10.1', 'Link-local (APIPA)'],
    ['224.0.0.251', 'Multicast'],
    ['255.255.255.255', 'Broadcast'],
    ['250.0.0.1', 'Reserved'],
    ['0.1.2.3', 'This network'],
    ['8.8.8.8', 'Public'],
  ])('%s is %s', (ip, kind) => expect(k(ip)).toBe(kind));
});

describe('IPv6', () => {
  it('/64', () => {
    expect(calc6('2001:db8:abcd:12::99', 64)).toMatchObject({
      cidr: '2001:db8:abcd:12::/64',
      first: '2001:db8:abcd:12::',
      last: '2001:db8:abcd:12:ffff:ffff:ffff:ffff',
      size: '2^64',
    });
  });
  it('/128 and /120', () => {
    expect(calc6('::1', 128)).toMatchObject({ first: '::1', last: '::1', size: '1' });
    expect(calc6('2001:db8::1', 120)).toMatchObject({ last: '2001:db8::ff', size: '256' });
  });
  it('/0 and contains', () => {
    expect(calc6('2001:db8::1', 0)!.last).toBe('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff');
    expect(contains6('2001:db8::', 32, '2001:db8:ffff::1')).toBe(true);
    expect(contains6('2001:db8::', 32, '2001:db9::1')).toBe(false);
    expect(calc6('2001:db8::', 129)).toBeNull();
  });
});

describe('parseInput', () => {
  it.each([
    ['10.0.0.5/24', { family: 4, address: '10.0.0.5', prefix: 24 }],
    ['10.0.0.5 / 24', { family: 4, address: '10.0.0.5', prefix: 24 }],
    ['10.0.0.5 255.255.255.0', { family: 4, address: '10.0.0.5', prefix: 24 }],
    ['10.0.0.5/255.255.254.0', { family: 4, address: '10.0.0.5', prefix: 23 }],
    ['10.0.0.5 0.0.0.255', { family: 4, address: '10.0.0.5', prefix: 24 }],
    ['10.0.0.5', { family: 4, address: '10.0.0.5', prefix: null }],
    ['2001:db8::/48', { family: 6, address: '2001:db8::', prefix: 48 }],
    ['2001:db8::1', { family: 6, address: '2001:db8::1', prefix: null }],
  ])('%s', (s, v) => expect(parseInput(s)).toEqual(v));
  it.each(['', 'foo', '10.0.0.5/33', '10.0.0.5 255.0.255.0', '2001:db8::/129', '10.0.0/24'])(
    'rejects %j',
    (s) => expect(parseInput(s)).toBeNull(),
  );
  it('default prefixes', () => {
    expect(defaultPrefix(parseInput('10.1.1.1')!)).toBe(8);
    expect(defaultPrefix(parseInput('172.16.1.1')!)).toBe(16);
    expect(defaultPrefix(parseInput('192.168.1.1')!)).toBe(24);
    expect(defaultPrefix(parseInput('2001:db8::1')!)).toBe(64);
  });
  it('int round trip', () => {
    expect(intToIp(ipToInt([1, 2, 3, 4]))).toBe('1.2.3.4');
  });
});
