import { describe, expect, it } from 'vitest';
import { search } from './search';

describe('search', () => {
  it('finds tools by name, alias and typo', () => {
    expect(search('subnet')[0]?.id).toBe('tool:subnet');
    expect(search('nslookup')[0]?.id).toBe('tool:dns');
    expect(search('dmarc')[0]?.id).toBe('tool:mail');
    expect(search('diagnstics')[0]?.id).toBe('tool:diagnostics');
    expect(search('barc')[0]?.id).toBe('tool:scan');
  });

  it('returns nothing for blank queries', () => {
    expect(search('  ')).toEqual([]);
  });
});
