import { describe, expect, it } from 'vitest';
import { dohQuery, parseDoh, reverseName, txtValue, RESOLVERS } from './doh';

describe('doh', () => {
  it('parses a JSON answer', () => {
    const r = parseDoh({
      Status: 0,
      Answer: [{ name: 'example.com.', type: 15, TTL: 300, data: '10 mail.example.com.' }],
    });
    expect(r.rcode).toBe('NOERROR');
    expect(r.answers).toEqual([
      { name: 'example.com', type: 15, typeName: 'MX', ttl: 300, data: '10 mail.example.com.' },
    ]);
  });

  it('names NXDOMAIN and unknown types', () => {
    const r = parseDoh({
      Status: 3,
      Authority: [{ name: 'com.', type: 6, TTL: 900, data: 'a b' }],
    });
    expect(r.rcode).toBe('NXDOMAIN');
    expect(r.authority[0]!.typeName).toBe('SOA');
    expect(parseDoh({ Status: 0, Answer: [{ type: 99 }] }).answers[0]!.typeName).toBe('TYPE99');
    expect(parseDoh(null).status).toBe(-1);
  });

  it('joins split TXT strings and unescapes', () => {
    expect(txtValue('"v=spf1 include:a.example " "-all"')).toBe('v=spf1 include:a.example -all');
    expect(txtValue('"say \\"hi\\""')).toBe('say "hi"');
    expect(txtValue('bare')).toBe('bare');
  });

  it('builds reverse names', () => {
    expect(reverseName('192.0.2.1')).toBe('1.2.0.192.in-addr.arpa');
    expect(reverseName('2001:db8::1')).toBe(
      '1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa',
    );
    expect(reverseName('example.com')).toBeNull();
  });

  it('builds resolver URLs and sends the DoH accept header to Cloudflare', async () => {
    expect(RESOLVERS.google.url('example.com', 'MX')).toBe(
      'https://dns.google/resolve?name=example.com&type=MX',
    );
    let seen: RequestInit | undefined;
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      seen = init;
      return new Response('{"Status":0}');
    }) as unknown as typeof fetch;
    const r = await dohQuery('example.com', 'A', 'cloudflare', { fetchImpl });
    expect((seen?.headers as Record<string, string>).accept).toBe('application/dns-json');
    expect(r.provider).toBe('Cloudflare DNS');
    expect(r.data.rcode).toBe('NOERROR');
  });
});
