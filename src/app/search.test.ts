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

  it('finds Library pages and jumps to matching headings', () => {
    const hits = search('poe');
    expect(hits.some((h) => h.type === 'library')).toBe(true);
    const section = hits.find((h) => h.href.includes('?h='));
    expect(section?.href).toMatch(/^#\/library\/[\w/-]+\?h=[a-z0-9-]+$/);
  });

  it('returns nothing for blank queries', () => {
    expect(search('  ')).toEqual([]);
  });
});
