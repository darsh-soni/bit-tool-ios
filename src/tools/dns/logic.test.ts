import { describe, expect, it } from 'vitest';
import { displayValue, formatTtl, planQueries, sortAnswers, ALL_TYPES } from './logic';
import type { DohAnswer } from '../../lib/doh';

const a = (typeName: string, data: string): DohAnswer => ({
  name: 'example.com',
  type: 0,
  typeName,
  ttl: 300,
  data,
});

describe('planQueries', () => {
  it('domain with a type', () => {
    expect(planQueries(' Example.COM ', 'MX')).toEqual({
      kind: 'name',
      name: 'example.com',
      queries: [{ name: 'example.com', type: 'MX' }],
    });
  });
  it('ALL expands', () => {
    const t = planQueries('example.com', 'ALL');
    expect(t.kind === 'name' && t.queries.map((q) => q.type)).toEqual(ALL_TYPES);
  });
  it('IPs get an automatic PTR', () => {
    expect(planQueries('192.0.2.1', 'A')).toEqual({
      kind: 'ip',
      ip: '192.0.2.1',
      queries: [{ name: '1.2.0.192.in-addr.arpa', type: 'PTR' }],
    });
    const v6 = planQueries('2001:db8::1', 'MX');
    expect(v6.kind === 'ip' && v6.queries[0]!.name.endsWith('.ip6.arpa')).toBe(true);
  });
  it('emails use the domain; SRV names work', () => {
    expect(planQueries('user@example.org', 'MX')).toMatchObject({ name: 'example.org' });
    expect(planQueries('_sip._tls.example.com', 'SRV')).toMatchObject({
      name: '_sip._tls.example.com',
    });
    expect(planQueries('1.2.0.192.in-addr.arpa', 'PTR')).toMatchObject({ kind: 'name' });
  });
  it('rejects junk', () => {
    expect(planQueries('', 'A')).toEqual({ kind: 'invalid' });
    expect(planQueries('not a domain', 'A')).toEqual({ kind: 'invalid' });
  });
});

describe('display', () => {
  it('joins TXT and strips trailing dots', () => {
    expect(displayValue(a('TXT', '"v=spf1 " "-all"'))).toBe('v=spf1 -all');
    expect(displayValue(a('MX', '10 mail.example.com.'))).toBe('10 mail.example.com');
    expect(
      displayValue(a('SOA', 'ns1.example.com. hostmaster.example.com. 1 7200 3600 1209600 300')),
    ).toBe('ns1.example.com hostmaster.example.com 1 7200 3600 1209600 300');
    expect(displayValue(a('A', '192.0.2.1'))).toBe('192.0.2.1');
  });
  it('sorts MX by preference', () => {
    const s = sortAnswers([
      a('MX', '20 b.example.'),
      a('MX', '5 a.example.'),
      a('MX', '10 c.example.'),
    ]);
    expect(s.map((x) => x.data)).toEqual(['5 a.example.', '10 c.example.', '20 b.example.']);
  });
  it('formats TTLs', () => {
    expect(formatTtl(30)).toBe('30s');
    expect(formatTtl(300)).toBe('5m');
    expect(formatTtl(3660)).toBe('1h 1m');
    expect(formatTtl(86400)).toBe('1d');
    expect(formatTtl(90000)).toBe('1d 1h');
  });
});
