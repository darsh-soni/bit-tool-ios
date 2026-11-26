import { describe, expect, it } from 'vitest';
import { detect } from '../lib/detect';
import { TOOLS } from './registry';
import { suggest } from './suggest';

describe('suggest', () => {
  it('offers domain tools for a domain with the input prefilled', () => {
    const [s] = suggest(detect('example.com'), TOOLS);
    const ids = s!.tools.map((t) => t.tool.id);
    expect(ids).toEqual(expect.arrayContaining(['dns', 'mail', 'whois']));
    expect(s!.tools.find((t) => t.tool.id === 'dns')!.href).toBe('#/dns?d=example.com');
    expect(s!.tools.find((t) => t.tool.id === 'whois')!.href).toBe('#/whois?q=example.com');
  });

  it('feeds the domain part of an email to domain tools', () => {
    const [s] = suggest(detect('user@example.com'), TOOLS);
    expect(s!.tools.find((t) => t.tool.id === 'mail')!.href).toBe('#/mail?d=user%40example.com');
    expect(s!.tools.find((t) => t.tool.id === 'dns')!.href).toBe('#/dns?d=example.com');
  });

  it('maps every detectable kind except headers to at least one tool', () => {
    const samples = [
      'example.com',
      'a@example.com',
      '192.0.2.1',
      '2001:db8::1',
      '10.0.0.0/8',
      'aa:bb:cc:dd:ee:ff',
      'SGVsbG8gd29ybGQ=',
      'a%20b',
      '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
      '1700000000',
    ];
    for (const s of samples) {
      const [first] = suggest(detect(s), TOOLS);
      expect(first?.tools.length, s).toBeGreaterThan(0);
    }
  });
});
