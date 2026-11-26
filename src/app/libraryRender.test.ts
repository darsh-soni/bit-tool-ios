import { describe, expect, it } from 'vitest';
import { escapeHtml, renderMarkdown, slugify } from './libraryRender';

describe('slugify', () => {
  it.each([
    ['Event IDs (Security log)', 'event-ids-security-log'],
    ['  T568A / T568B  ', 't568a-t568b'],
    ['Wi-Fi 6 GHz', 'wi-fi-6-ghz'],
    ['Café & DNS', 'cafe-dns'],
    ['***', 'section'],
  ])('%s', (input, out) => expect(slugify(input)).toBe(out));
});

describe('renderMarkdown', () => {
  it('gives headings unique ids and collects them', () => {
    const r = renderMarkdown('# Title\n\n## Web `ports`\n\n## Web ports\n\n### *Mail*');
    expect(r.headings).toEqual([
      { id: 'title', text: 'Title', depth: 1 },
      { id: 'web-ports', text: 'Web ports', depth: 2 },
      { id: 'web-ports-2', text: 'Web ports', depth: 2 },
      { id: 'mail', text: 'Mail', depth: 3 },
    ]);
    expect(r.html).toContain('<h2 id="web-ports">Web <code>ports</code></h2>');
    expect(r.html).toContain('<h3 id="mail"><em>Mail</em></h3>');
  });

  it('escapes raw HTML and drops comments', () => {
    const r = renderMarkdown(
      'Hello <script>alert(1)</script> there <!-- verify -->\n\n<div onclick="x()">block</div>\n\n<!-- hidden -->',
    );
    expect(r.html).not.toMatch(/<script|<div onclick|<!--/);
    expect(r.html).toContain('&lt;script&gt;');
    expect(r.html).not.toContain('verify');
    expect(r.html).not.toContain('hidden');
  });

  it('adds a copy button to every code block and escapes code', () => {
    const r = renderMarkdown(
      '```powershell\nGet-Thing | Where { $_.A -lt 3 } # <tag>\n```\n\n```\nplain\n```',
    );
    expect(r.html.match(/class="lib-copy" aria-label="Copy code"/g)).toHaveLength(2);
    expect(r.html).toContain('<code class="language-powershell">');
    expect(r.html).toContain('-lt 3 } # &lt;tag&gt;');
  });

  it('wraps tables for horizontal scroll', () => {
    const r = renderMarkdown('| Port | Use |\n| --- | --- |\n| 443 | HTTPS |');
    expect(r.html).toMatch(/<div class="lib-table" tabindex="0"><table>[\s\S]*<\/table><\/div>/);
    expect(r.html).toContain('<td>443</td>');
  });

  it('only keeps safe links and opens external ones in a new tab', () => {
    const r = renderMarkdown(
      '[MS](https://admin.microsoft.com) [app](#/subnet) [bad](javascript:alert(1)) ![img](https://example.com/x.png)',
    );
    expect(r.html).toContain(
      '<a href="https://admin.microsoft.com" target="_blank" rel="noopener noreferrer">MS</a>',
    );
    expect(r.html).toContain('<a href="#/subnet">app</a>');
    expect(r.html).not.toContain('javascript:');
    expect(r.html).not.toContain('<img');
  });

  it('escapeHtml', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});
