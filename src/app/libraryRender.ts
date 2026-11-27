/**
 * Library Markdown -> HTML. Only renders our own build-time pages, but still:
 * raw HTML is escaped (comments such as `<!-- verify -->` are dropped), images are not loaded,
 * and links are limited to http(s), mailto, tel and in-app `#/` routes.
 * Headings get stable ids, tables are wrapped for horizontal scroll and every code block
 * gets a "Copy code" button (wired up by LibraryPage with event delegation).
 */
import { Marked, type Tokens } from 'marked';
import { slugify, plainHeading as plain } from '../lib/slug';

export { slugify };

export interface RenderedHeading {
  id: string;
  text: string;
  depth: number;
}

export interface Rendered {
  html: string;
  headings: RenderedHeading[];
}

const ESC: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]!);

const SAFE_HREF = /^(?:https?:|mailto:|tel:|#\/)/i;

export function renderMarkdown(source: string): Rendered {
  const headings: RenderedHeading[] = [];
  const used = new Map<string, number>();
  const marked = new Marked({ gfm: true, async: false });
  marked.use({
    renderer: {
      html({ text }: Tokens.HTML | Tokens.Tag) {
        const t = text.replace(/<!--[\s\S]*?-->/g, '');
        return t.trim() ? escapeHtml(t) : '';
      },
      heading(this: { parser: { parseInline: (t: Tokens.Heading['tokens']) => string } }, token) {
        const text = plain(token.text);
        const base = slugify(text);
        const n = used.get(base) ?? 0;
        used.set(base, n + 1);
        const id = n ? `${base}-${n + 1}` : base;
        headings.push({ id, text, depth: token.depth });
        return `<h${token.depth} id="${id}">${this.parser.parseInline(token.tokens)}</h${token.depth}>\n`;
      },
      code({ text, lang }: Tokens.Code) {
        const language = (lang ?? '').match(/^\S*/)?.[0] ?? '';
        const cls = language ? ` class="language-${escapeHtml(language)}"` : '';
        return (
          `<div class="lib-code">` +
          `<button type="button" class="lib-copy" aria-label="Copy code">Copy</button>` +
          `<pre><code${cls}>${escapeHtml(text)}</code></pre></div>\n`
        );
      },
      link(this: { parser: { parseInline: (t: Tokens.Link['tokens']) => string } }, token) {
        const inner = this.parser.parseInline(token.tokens);
        if (!SAFE_HREF.test(token.href)) return inner;
        const external = /^https?:/i.test(token.href);
        const title = token.title ? ` title="${escapeHtml(token.title)}"` : '';
        return `<a href="${escapeHtml(token.href)}"${title}${
          external ? ' target="_blank" rel="noopener noreferrer"' : ''
        }>${inner}</a>`;
      },
      image({ text }: Tokens.Image) {
        return escapeHtml(text);
      },
    },
    hooks: {
      postprocess(html: string) {
        return html
          .replace(/<table>/g, '<div class="lib-table" tabindex="0"><table>')
          .replace(/<\/table>/g, '</table></div>');
      },
    },
  });
  const html = marked.parse(source, { async: false });
  return { html, headings };
}
