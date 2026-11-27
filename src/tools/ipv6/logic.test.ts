import { describe, expect, it } from 'vitest';
import {
  classify,
  compress,
  eui64,
  expand,
  groupBinary,
  interfaceId,
  parse6,
  prefixInfo,
  randomGlobalId,
  reverseName,
  ulaFromGlobalId,
} from './logic';

const G = (s: string) => {
  const p = parse6(s);
  if (!p) throw new Error(`bad ${s}`);
  return p.groups;
};

describe('parse6', () => {
  it('address, prefix, zone, brackets', () => {
    expect(parse6('2001:db8::1')).toEqual({
      groups: [0x2001, 0xdb8, 0, 0, 0, 0, 0, 1],
      prefix: null,
      zone: null,
    });
    expect(parse6('2001:db8::/48')?.prefix).toBe(48);
    expect(parse6('fe80::1%en0')?.zone).toBe('en0');
    expect(parse6('fe80::1%en0/64')).toMatchObject({ zone: 'en0', prefix: 64 });
    expect(parse6('[2001:db8::1]')?.groups[7]).toBe(1);
  });
  it('rejects junk', () => {
    expect(parse6('')).toBeNull();
    expect(parse6('2001:db8::/129')).toBeNull();
    expect(parse6('192.0.2.1')).toBeNull();
    expect(parse6('2001:db8:::1')).toBeNull();
    expect(parse6('2001:db8::g')).toBeNull();
  });
});

describe('RFC 5952 compression', () => {
  const cases: [string, string][] = [
    // RFC 5952 §4 examples.
    ['2001:db8:0:0:1:0:0:1', '2001:db8::1:0:0:1'], // first of two equal runs
    ['2001:0db8:0:0:0:0:2:1', '2001:db8::2:1'], // leading zeros dropped
    ['2001:db8:0:1:1:1:1:1', '2001:db8:0:1:1:1:1:1'], // single 0 group not shortened
    ['2001:db8:0:0:0:1:0:0', '2001:db8::1:0:0'], // longest run wins
    ['2001:DB8::ABCD', '2001:db8::abcd'], // lowercase
    ['2001:0db8:0000:0000:0000:0000:0000:0001', '2001:db8::1'],
    ['0:0:0:0:0:0:0:0', '::'],
    ['0:0:0:0:0:0:0:1', '::1'],
    ['fe80:0:0:0:0:0:0:0', 'fe80::'],
    ['::ffff:c000:0201', '::ffff:192.0.2.1'], // IPv4-mapped keeps dotted tail (§5)
  ];
  for (const [input, out] of cases)
    it(`${input} → ${out}`, () => {
      expect(compress(G(input))).toBe(out);
    });
  it('expand', () => {
    expect(expand(G('2001:db8::1'))).toBe('2001:0db8:0000:0000:0000:0000:0000:0001');
    expect(expand(G('::'))).toBe('0000:0000:0000:0000:0000:0000:0000:0000');
  });
});

describe('classify', () => {
  const t = (s: string) => classify(G(s));
  it('types', () => {
    expect(t('::').type).toBe('Unspecified');
    expect(t('::1').type).toBe('Loopback');
    expect(t('2606:4700:4700::1111').type).toBe('Global unicast');
    expect(t('2001:db8::1').type).toBe('Documentation');
    expect(t('fd12:3456:789a::1').type).toBe('Unique local (ULA)');
    expect(t('fc00::1').note).toMatch(/reserved/);
    expect(t('fe80::1').type).toBe('Link-local');
    expect(t('febf:ffff::1').type).toBe('Link-local');
    expect(t('fec0::1').type).toBe('Site-local (deprecated)');
    expect(t('4000::1').type).toBe('Reserved');
    expect(t('64:ff9b::192.0.2.33').extra).toEqual([['IPv4 address', '192.0.2.33']]);
  });
  it('ULA global ID', () => {
    expect(t('fd12:3456:789a:1::1').extra).toEqual([['Global ID', '123456789a']]);
  });
  it('IPv4-mapped', () => {
    const c = t('::ffff:192.0.2.128');
    expect(c.type).toBe('IPv4-mapped');
    expect(c.extra).toEqual([['IPv4 address', '192.0.2.128']]);
  });
  it('6to4 embeds the IPv4 address', () => {
    const c = t('2002:c000:0204::1');
    expect(c.type).toBe('6to4');
    expect(c.extra).toEqual([['Embedded IPv4', '192.0.2.4']]);
  });
  it('Teredo (RFC 4380 example)', () => {
    const c = t('2001:0000:4136:e378:8000:63bf:3fff:fdd2');
    expect(c.type).toBe('Teredo');
    expect(Object.fromEntries(c.extra)).toEqual({
      'Teredo server': '65.54.227.120',
      'Client public IPv4': '192.0.2.45',
      'Client UDP port': '40000',
      Flags: '0x8000 (cone NAT)',
    });
  });
  it('multicast scopes and well-known groups', () => {
    expect(t('ff02::1').type).toBe('Multicast (link-local)');
    expect(Object.fromEntries(t('ff02::1').extra).Group).toBe('all nodes');
    expect(t('ff05::1:3').type).toBe('Multicast (site-local)');
    expect(t('ff0e::101').type).toBe('Multicast (global)');
    expect(t('ff08::1').type).toBe('Multicast (organization-local)');
    expect(t('ff01::1').type).toBe('Multicast (interface-local)');
    expect(t('ff15::1').extra[1]).toEqual(['Flags', 'transient (T=1)']);
    expect(t('ff07::1').type).toBe('Multicast (reserved scope)');
    expect(t('ff02::1:ff9a:bcde').extra.at(-1)).toEqual([
      'Group',
      'solicited-node for addresses ending 9a:bcde',
    ]);
  });
});

describe('reverseName', () => {
  it('RFC 3596 example', () => {
    expect(reverseName(G('4321:0:1:2:3:4:567:89ab'))).toBe(
      'b.a.9.8.7.6.5.0.4.0.0.0.3.0.0.0.2.0.0.0.1.0.0.0.0.0.0.0.1.2.3.4.ip6.arpa',
    );
  });
  it('prefix zones', () => {
    expect(reverseName(G('2001:db8::'), 32)).toBe('8.b.d.0.1.0.0.2.ip6.arpa');
    expect(reverseName(G('2001:db8:abcd::'), 48)).toBe('d.c.b.a.8.b.d.0.1.0.0.2.ip6.arpa');
    expect(reverseName(G('2001:db8::'), 34)).toBe('8.b.d.0.1.0.0.2.ip6.arpa');
    expect(reverseName(G('2001:db8::'), 0)).toBe('ip6.arpa');
  });
});

describe('binary and interface ID', () => {
  it('groupBinary', () => {
    expect(groupBinary(0x2001)).toBe('0010000000000001');
    expect(groupBinary(0)).toHaveLength(16);
  });
  it('recognises EUI-64 interface IDs and recovers the MAC', () => {
    expect(interfaceId(G('fe80::3656:78ff:fe9a:bcde'))).toEqual({
      iid: '3656:78ff:fe9a:bcde',
      mac: '34:56:78:9a:bc:de',
    });
    expect(interfaceId(G('2001:db8::1'))).toEqual({ iid: '0:0:0:1', mac: null });
  });
  it('prefixInfo', () => {
    expect(prefixInfo(G('2001:db8:abcd:12::99'), 64)).toEqual({
      network: '2001:db8:abcd:12::',
      first: '2001:db8:abcd:12::',
      last: '2001:db8:abcd:12:ffff:ffff:ffff:ffff',
      size: '2^64',
      cidr: '2001:db8:abcd:12::/64',
    });
    expect(prefixInfo(G('2001:db8::'), 120).size).toBe('256');
    expect(prefixInfo(G('2001:db8::1'), 0).cidr).toBe('::/0');
  });
});

describe('EUI-64', () => {
  it('RFC 4291 style example: flip U/L, insert fffe', () => {
    const r = eui64('34-56-78-9A-BC-DE');
    expect(r).toEqual({
      mac: '34:56:78:9a:bc:de',
      iid: '3656:78ff:fe9a:bcde',
      address: 'fe80::3656:78ff:fe9a:bcde',
      prefixWarning: undefined,
    });
  });
  it('locally administered MAC loses the bit', () => {
    expect(eui64('02:00:5e:10:00:01')?.iid).toBe('0:5eff:fe10:1');
  });
  it('with a global prefix, any MAC format', () => {
    expect(eui64('0011.2233.4455', '2001:db8:1:2::/64')?.address).toBe(
      '2001:db8:1:2:211:22ff:fe33:4455',
    );
    expect(eui64('001122334455', '2001:db8:1:2::')?.address).toBe(
      '2001:db8:1:2:211:22ff:fe33:4455',
    );
  });
  it('host bits in the prefix are ignored; odd prefix lengths warn', () => {
    expect(eui64('00:11:22:33:44:55', '2001:db8:1:2::abcd/64')?.address).toBe(
      '2001:db8:1:2:211:22ff:fe33:4455',
    );
    expect(eui64('00:11:22:33:44:55', '2001:db8:1::/48')?.prefixWarning).toMatch(/\/48/);
    expect(eui64('00:11:22:33:44:55', '2001:db8:1:2:3::/80')?.prefixWarning).toMatch(/\/80/);
  });
  it('bad input', () => {
    expect(eui64('nope')).toBeNull();
    expect(eui64('00:11:22:33:44:55', 'junk')).toMatchObject({ address: null });
  });
});

describe('ULA', () => {
  it('builds fdXX:XXXX:XXXX::/48 and /64s', () => {
    expect(ulaFromGlobalId('123456789A', 3)).toEqual({
      globalId: '123456789a',
      prefix: 'fd12:3456:789a::/48',
      subnets: ['fd12:3456:789a::/64', 'fd12:3456:789a:1::/64', 'fd12:3456:789a:2::/64'],
    });
    expect(ulaFromGlobalId('0000000001', 1)?.prefix).toBe('fd00:0:1::/48');
    expect(ulaFromGlobalId('xyz')).toBeNull();
    expect(ulaFromGlobalId('12345678')).toBeNull();
  });
  it('random global ID uses 5 random bytes', () => {
    const id = randomGlobalId((a) => {
      a.set([0xab, 0xcd, 0x01, 0x23, 0x45]);
      return a;
    });
    expect(id).toBe('abcd012345');
    expect(ulaFromGlobalId(id)?.prefix).toBe('fdab:cd01:2345::/48');
    const r = randomGlobalId((a) => crypto.getRandomValues(a));
    expect(r).toMatch(/^[0-9a-f]{10}$/);
    expect(classify(G(ulaFromGlobalId(r)!.prefix.replace('/48', '1'))).type).toBe(
      'Unique local (ULA)',
    );
  });
});
