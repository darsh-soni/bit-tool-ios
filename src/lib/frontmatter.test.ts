import { describe, expect, it } from 'vitest';
import { parseFrontmatter } from './frontmatter';

describe('parseFrontmatter', () => {
  it('reads title, pack and tags', () => {
    const p = parseFrontmatter(
      '---\ntitle: Ports and protocols\npack: network\ntags: [ports, "tcp", udp]\n---\n# Common ports\n\n## Mail\ntext',
    );
    expect(p.data).toEqual({
      title: 'Ports and protocols',
      pack: 'network',
      tags: ['ports', 'tcp', 'udp'],
    });
    expect(p.headings).toEqual(['Common ports', 'Mail']);
    expect(p.body.startsWith('# Common ports')).toBe(true);
  });

  it('falls back to the first heading and default pack', () => {
    const p = parseFrontmatter('# Hello\nworld');
    expect(p.data).toEqual({ title: 'Hello', pack: 'general', tags: [] });
  });

  it('handles CRLF, BOM and comma tags without brackets', () => {
    const p = parseFrontmatter('\uFEFF---\r\ntitle: "X"\r\ntags: a, b\r\n---\r\nbody');
    expect(p.data.title).toBe('X');
    expect(p.data.tags).toEqual(['a', 'b']);
    expect(p.body).toBe('body');
  });
});
