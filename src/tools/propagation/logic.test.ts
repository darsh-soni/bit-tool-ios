import { describe, expect, it } from 'vitest';
import { parseDoh } from '../../lib/doh';
import {
  PUBLIC_RESOLVERS,
  answerFor,
  compare,
  matchesExpected,
  normaliseValue,
  parseType,
  propagationName,
  summaryText,
  type Outcome,
  type ResolverAnswer,
} from './logic';

const ok = (id: string, values: string[], rcode = 'NOERROR', ttl = 300): Outcome => ({
  id,
  ok: true,
  answer: { rcode, values: [...values].sort(), ttl },
  ms: 20,
});
const bad = (id: string): Outcome => ({ id, ok: false, error: 'CORS' });

describe('resolvers', () => {
  it('builds the four URLs', () => {
    const urls = Object.fromEntries(
      PUBLIC_RESOLVERS.map((r) => [r.id, r.url('example.com', 'MX')]),
    );
    expect(urls).toEqual({
      cloudflare: 'https://cloudflare-dns.com/dns-query?name=example.com&type=MX',
      google: 'https://dns.google/resolve?name=example.com&type=MX',
      quad9: 'https://dns.quad9.net:5053/dns-query?name=example.com&type=MX',
      adguard: 'https://dns.adguard-dns.com/resolve?name=example.com&type=MX',
    });
    expect(PUBLIC_RESOLVERS.find((r) => r.id === 'quad9')?.headers).toEqual({
      accept: 'application/dns-json',
    });
  });
});

describe('inputs', () => {
  it('names', () => {
    expect(propagationName(' WWW.Example.com ')).toBe('www.example.com');
    expect(propagationName('a@example.org')).toBe('example.org');
    expect(propagationName('https://example.net/path')).toBe('example.net');
    expect(propagationName('_sip._tls.example.com')).toBe('_sip._tls.example.com');
    expect(propagationName('not a name')).toBeNull();
    expect(propagationName('')).toBeNull();
  });
  it('types', () => {
    expect(parseType('mx')).toBe('MX');
    expect(parseType('PTR')).toBe('A');
    expect(parseType('')).toBe('A');
  });
});

describe('answerFor', () => {
  it('keeps only the requested type, normalised, sorted, min TTL', () => {
    const r = parseDoh({
      Status: 0,
      Answer: [
        { name: 'www.example.com.', type: 5, TTL: 3600, data: 'Example.com.' },
        { name: 'example.com.', type: 1, TTL: 120, data: '192.0.2.2' },
        { name: 'example.com.', type: 1, TTL: 90, data: '192.0.2.1' },
      ],
    });
    expect(answerFor(r, 'A')).toEqual({
      rcode: 'NOERROR',
      values: ['192.0.2.1', '192.0.2.2'],
      ttl: 90,
    });
    expect(answerFor(r, 'CNAME').values).toEqual(['example.com']);
  });
  it('empty and NXDOMAIN', () => {
    expect(answerFor(parseDoh({ Status: 3 }), 'A')).toEqual({
      rcode: 'NXDOMAIN',
      values: [],
      ttl: undefined,
    });
  });
  it('normalises values', () => {
    expect(normaliseValue('MX', '10  Mail.Example.COM.')).toBe('10 mail.example.com');
    expect(normaliseValue('TXT', '"v=spf1 " "-all"')).toBe('v=spf1 -all');
    expect(normaliseValue('CAA', '0 issue "LetsEncrypt.org"')).toBe('0 issue "LetsEncrypt.org"');
  });
});

describe('compare', () => {
  it('all match', () => {
    const c = compare([ok('a', ['192.0.2.1']), ok('b', ['192.0.2.1']), ok('c', ['192.0.2.1'])]);
    expect(c.state).toBe('all-match');
    expect(c.odd).toEqual([]);
    expect(summaryText(c, (x) => x)).toBe('All 3 resolvers match');
  });
  it('order does not matter, TTL does not matter', () => {
    const c = compare([
      ok('a', ['192.0.2.1', '192.0.2.2'], 'NOERROR', 10),
      ok('b', ['192.0.2.2', '192.0.2.1'], 'NOERROR', 300),
    ]);
    expect(c.state).toBe('all-match');
  });
  it('finds the odd one out', () => {
    const c = compare([
      ok('cloudflare', ['192.0.2.9']),
      ok('google', ['192.0.2.9']),
      ok('quad9', ['192.0.2.1']),
      ok('adguard', ['192.0.2.9']),
    ]);
    expect(c).toMatchObject({
      state: 'differ',
      majority: ['cloudflare', 'google', 'adguard'],
      odd: ['quad9'],
    });
    expect(summaryText(c, (x) => x.toUpperCase())).toBe('Differs at QUAD9');
  });
  it('rcode differences count', () => {
    const c = compare([ok('a', [], 'NXDOMAIN'), ok('b', [], 'NOERROR'), ok('c', [], 'NOERROR')]);
    expect(c.odd).toEqual(['a']);
  });
  it('a tie has no odd one out', () => {
    const c = compare([ok('a', ['1']), ok('b', ['1']), ok('c', ['2']), ok('d', ['2'])]);
    expect(c).toMatchObject({ state: 'differ', majority: [], odd: [] });
    expect(summaryText(c, (x) => x)).toBe('Resolvers differ (no majority)');
  });
  it('failures do not break the others', () => {
    const c = compare([ok('a', ['1']), bad('b'), ok('c', ['1'])]);
    expect(c).toMatchObject({ state: 'all-match', answered: 2, failed: 1 });
    expect(summaryText(c, (x) => x)).toBe('All 2 resolvers match · 1 failed');
    const none = compare([bad('a'), bad('b')]);
    expect(none.state).toBe('none');
    expect(summaryText(none, (x) => x)).toBe('No resolver answered');
  });
});

describe('matchesExpected', () => {
  const a = (values: string[]): ResolverAnswer => ({ rcode: 'NOERROR', values });
  it('A and CNAME', () => {
    expect(matchesExpected('A', a(['192.0.2.1', '192.0.2.2']), ' 192.0.2.2 ')).toBe(true);
    expect(matchesExpected('A', a(['192.0.2.1']), '192.0.2.3')).toBe(false);
    expect(matchesExpected('CNAME', a(['host.example.net']), 'HOST.example.net.')).toBe(true);
    expect(matchesExpected('A', a(['192.0.2.1']), '')).toBe(false);
  });
  it('MX matches with or without preference', () => {
    const mx = a(['10 mail.example.com']);
    expect(matchesExpected('MX', mx, 'mail.example.com')).toBe(true);
    expect(matchesExpected('MX', mx, '10 mail.example.com.')).toBe(true);
    expect(matchesExpected('MX', mx, '20 mail.example.com')).toBe(false);
  });
  it('TXT is exact, quotes optional', () => {
    const t = a(['v=spf1 -all', 'MS=ms123']);
    expect(matchesExpected('TXT', t, 'MS=ms123')).toBe(true);
    expect(matchesExpected('TXT', t, '"MS=ms123"')).toBe(true);
    expect(matchesExpected('TXT', t, 'ms=ms123')).toBe(false);
  });
});
