import { describe, expect, it } from 'vitest';
import {
  formatPrefix,
  lookupVendor,
  macFlags,
  macFormats,
  parseMacInput,
  parseOuiPack,
} from './logic';

const PACK = `# MAC vendor pack. Source: test fixture.
# 4 prefixes
00000C\tCisco Systems, Inc
0055DA\tIEEE Registration Authority
0055DA1\tExample MA-M Vendor
70B3D5\tIEEE Registration Authority
70B3D522A\tExample MA-S Vendor
bad line
ZZZZZZ\tNope
3C22FB\t
`;

describe('parseMacInput', () => {
  it('accepts all four formats', () => {
    for (const s of ['00:0c:29:ab:cd:ef', '00-0C-29-AB-CD-EF', '000c.29ab.cdef', '000C29ABCDEF'])
      expect(parseMacInput(s)).toEqual({
        kind: 'mac',
        mac: '00:0c:29:ab:cd:ef',
        hex: '000C29ABCDEF',
      });
  });
  it('accepts an OUI prefix alone', () => {
    expect(parseMacInput('00:1A:2B')).toEqual({ kind: 'oui', hex: '001A2B' });
    expect(parseMacInput('00-1a-2b')).toEqual({ kind: 'oui', hex: '001A2B' });
    expect(parseMacInput('001a2b')).toEqual({ kind: 'oui', hex: '001A2B' });
  });
  it('rejects junk', () => {
    expect(parseMacInput('')).toEqual({ kind: 'invalid' });
    expect(parseMacInput('00:1A-2B')).toEqual({ kind: 'invalid' });
    expect(parseMacInput('zz:zz:zz:zz:zz:zz')).toEqual({ kind: 'invalid' });
    expect(parseMacInput('00:11:22:33:44')).toEqual({ kind: 'invalid' });
  });
});

describe('macFormats', () => {
  it('converts', () => {
    expect(macFormats('aa:bb:cc:dd:ee:ff')).toEqual({
      colon: 'aa:bb:cc:dd:ee:ff',
      dash: 'AA-BB-CC-DD-EE-FF',
      cisco: 'aabb.ccdd.eeff',
      bare: 'aabbccddeeff',
    });
  });
});

describe('macFlags', () => {
  it('universally administered unicast', () => {
    expect(macFlags('000C29ABCDEF')).toEqual({ local: false, multicast: false, broadcast: false });
  });
  it('locally administered (randomised) addresses', () => {
    // Second hex digit 2, 6, A or E.
    for (const h of ['02', '16', 'DA', 'AE', 'f2'])
      expect(macFlags(`${h}0000000000`).local).toBe(true);
    expect(macFlags('F00000000000').local).toBe(false);
  });
  it('multicast and broadcast', () => {
    expect(macFlags('01005E000001')).toEqual({ local: false, multicast: true, broadcast: false });
    expect(macFlags('333300000001').multicast).toBe(true);
    expect(macFlags('FFFFFFFFFFFF')).toEqual({ local: true, multicast: true, broadcast: true });
  });
});

describe('OUI pack', () => {
  const map = parseOuiPack(PACK);
  it('parses entries, skipping comments and junk', () => {
    expect(map.size).toBe(5);
    expect(map.get('00000C')).toBe('Cisco Systems, Inc');
    expect(map.has('ZZZZZZ')).toBe(false);
    expect(map.has('3C22FB')).toBe(false);
  });
  it('MA-L lookup', () => {
    expect(lookupVendor(map, '00000C123456')).toEqual({
      vendor: 'Cisco Systems, Inc',
      prefix: '00000C',
      block: 'MA-L',
    });
    expect(lookupVendor(map, '00000c')).toMatchObject({ block: 'MA-L' });
  });
  it('longest prefix wins (MA-M and MA-S)', () => {
    expect(lookupVendor(map, '0055DA123456')).toMatchObject({
      vendor: 'Example MA-M Vendor',
      prefix: '0055DA1',
      block: 'MA-M',
    });
    expect(lookupVendor(map, '0055DA923456')).toMatchObject({
      vendor: 'IEEE Registration Authority',
      block: 'MA-L',
    });
    expect(lookupVendor(map, '70B3D522A001')).toMatchObject({
      vendor: 'Example MA-S Vendor',
      prefix: '70B3D522A',
      block: 'MA-S',
    });
  });
  it('misses', () => {
    expect(lookupVendor(map, '123456789ABC')).toBeNull();
    expect(lookupVendor(map, '00')).toBeNull();
  });
  it('formats prefixes', () => {
    expect(formatPrefix('70B3D522A')).toBe('70:B3:D5:22:A');
    expect(formatPrefix('00000C')).toBe('00:00:0C');
  });
});
