import { describe, expect, it } from 'vitest';
import {
  countryName,
  networkInfo,
  parseIpify,
  parseTrace,
  pickAddresses,
  PROVIDERS,
} from './logic';
import { summariseRdap } from '../../lib/rdap';

const TRACE = `fl=123f45
h=1.1.1.1
ip=203.0.113.7
ts=1764100000.123
visit_scheme=https
uag=Mozilla/5.0
colo=YYZ
sliver=none
http=http/2
loc=CA
tls=TLSv1.3
sni=off
warp=off
gateway=off
`;

describe('parseTrace', () => {
  it('reads key=value lines', () => {
    const t = parseTrace(TRACE);
    expect(t.ip).toBe('203.0.113.7');
    expect(t.colo).toBe('YYZ');
    expect(t.loc).toBe('CA');
    expect(t.uag).toBe('Mozilla/5.0');
  });
  it('keeps "=" in values and skips junk', () => {
    expect(parseTrace('a=b=c\nnoequals\n=x\r\n')).toEqual({ a: 'b=c' });
  });
});

describe('parseIpify', () => {
  it('accepts v4 and v6', () => {
    expect(parseIpify({ ip: '198.51.100.1' })).toBe('198.51.100.1');
    expect(parseIpify({ ip: '2001:db8::1' })).toBe('2001:db8::1');
  });
  it('rejects junk', () => {
    expect(parseIpify({ ip: 'nope' })).toBeNull();
    expect(parseIpify(null)).toBeNull();
    expect(parseIpify({})).toBeNull();
  });
});

describe('pickAddresses', () => {
  it('dual stack: v4 from api.ipify, v6 from api64', () => {
    const a = pickAddresses({
      trace: { ip: '2001:db8::7', colo: 'YYZ', loc: 'CA' },
      ipify64: '2001:db8::7',
      ipify4: '203.0.113.7',
    });
    expect(a.v4).toEqual({ value: '203.0.113.7', provider: PROVIDERS.ipify4 });
    expect(a.v6).toEqual({ value: '2001:db8::7', provider: PROVIDERS.ipify64 });
    expect(a.ipv6Works).toBe(true);
    expect(a.colo).toBe('YYZ');
  });
  it('v4 only network', () => {
    const a = pickAddresses({
      trace: { ip: '203.0.113.7' },
      ipify64: '203.0.113.7',
      ipify4: '203.0.113.7',
    });
    expect(a.v6).toBeUndefined();
    expect(a.ipv6Works).toBe(false);
  });
  it('falls back to the trace when ipify fails', () => {
    const a = pickAddresses({ trace: { ip: '203.0.113.9' }, ipify64: null, ipify4: null });
    expect(a.v4).toEqual({ value: '203.0.113.9', provider: PROVIDERS.trace });
  });
  it('v6 from the trace when api64 fails', () => {
    const a = pickAddresses({ trace: { ip: '2001:db8::9' }, ipify64: null, ipify4: null });
    expect(a.v4).toBeUndefined();
    expect(a.v6?.provider).toBe(PROVIDERS.trace);
  });
  it('nothing answered', () => {
    expect(pickAddresses({ trace: null, ipify64: null, ipify4: null })).toEqual({
      v4: undefined,
      v6: undefined,
      ipv6Works: false,
      colo: undefined,
      loc: undefined,
    });
  });
});

describe('networkInfo', () => {
  it('shows ASN when ARIN provides it', () => {
    const s = summariseRdap({
      name: 'EXAMPLE-NET',
      startAddress: '203.0.113.0',
      endAddress: '203.0.113.255',
      cidr0_cidrs: [{ v4prefix: '203.0.113.0', length: 24 }],
      arin_originas0_originautnums: [64500],
      entities: [{ roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', 'Ex ISP']]] }],
    });
    const n = networkInfo(s, 'rdap.arin.net');
    expect(n.asn).toBe('AS64500');
    expect(n.org).toBe('Ex ISP');
    expect(n.range).toBe('203.0.113.0/24');
    expect(n.netName).toBe('EXAMPLE-NET');
  });
  it('says when ASN is not provided', () => {
    const s = summariseRdap({ startAddress: '2001:db8::', endAddress: '2001:db8::ffff' });
    expect(networkInfo(s, 'rdap.db.ripe.net').asn).toBe('Not provided by rdap.db.ripe.net');
    expect(networkInfo(s, 'x').range).toBe('2001:db8:: – 2001:db8::ffff');
  });
});

describe('countryName', () => {
  it('names countries', () => {
    expect(countryName('ca')).toBe('Canada (CA)');
    expect(countryName(undefined)).toBeUndefined();
  });
});
