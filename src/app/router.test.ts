import { describe, expect, it } from 'vitest';
import { href, parseHash } from './router';

describe('router', () => {
  it('parses paths and query params', () => {
    expect(parseHash('#/dns?d=bercell.com&t=MX')).toEqual({
      path: '/dns',
      params: { d: 'bercell.com', t: 'MX' },
    });
    expect(parseHash('')).toEqual({ path: '/', params: {} });
    expect(parseHash('#/')).toEqual({ path: '/', params: {} });
    expect(parseHash('#settings/')).toEqual({ path: '/settings', params: {} });
    expect(parseHash('#/library/ports')).toEqual({ path: '/library/ports', params: {} });
    expect(parseHash('#/x?q=a%20b%2Bc')).toEqual({ path: '/x', params: { q: 'a b+c' } });
  });

  it('builds hrefs and drops empty params', () => {
    expect(href('/dns', { d: 'example.com', t: undefined, x: '' })).toBe('#/dns?d=example.com');
    expect(href('subnet', { q: '10.0.0.0/8' })).toBe('#/subnet?q=10.0.0.0%2F8');
    expect(parseHash(href('/x', { q: 'a&b=c' })).params.q).toBe('a&b=c');
  });
});
