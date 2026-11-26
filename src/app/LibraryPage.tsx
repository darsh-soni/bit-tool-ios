/**
 * One Library page: `#/library/<slug>?h=<heading-id>`. Lazy chunk: the Markdown files are
 * separate JS chunks (precached by the service worker), rendered with marked on demand.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { BookOpen } from 'lucide-preact';
import index from 'virtual:library-index';
import { Screen, EmptyState, Loading } from '../ui';
import { route } from './router';
import { updateParams } from './params';
import { copyText } from './clipboard';
import { parseFrontmatter } from '../lib/frontmatter';
import { renderMarkdown, type Rendered } from './libraryRender';
import './LibraryPage.css';

const files = import.meta.glob<string>('../library/**/*.md', { query: '?raw', import: 'default' });

export default function LibraryPage() {
  const slug = decodeURIComponent(route.value.path.replace(/^\/library\//, ''));
  const h = route.value.params.h ?? '';
  const meta = index.find((p) => p.slug === slug);
  const load = files[`../library/${slug}.md`];
  const [page, setPage] = useState<Rendered | Error | null>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!load) return;
    let live = true;
    setPage(null);
    load().then(
      (raw) => live && setPage(renderMarkdown(parseFrontmatter(raw).body)),
      (e: unknown) => live && setPage(e instanceof Error ? e : new Error(String(e))),
    );
    return () => {
      live = false;
    };
  }, [load]);

  const scrollTo = (id: string, smooth = false) => {
    const el = body.current?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: smooth && !reduce ? 'smooth' : 'auto', block: 'start' });
  };

  useEffect(() => {
    if (h && page && !(page instanceof Error)) requestAnimationFrame(() => scrollTo(h));
  }, [page, h]);

  const onClick = async (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest?.('.lib-copy');
    if (!btn) return;
    const code = btn.parentElement?.querySelector('code')?.textContent ?? '';
    if (await copyText(code.replace(/\n$/, ''))) {
      btn.textContent = 'Copied';
      setTimeout(() => (btn.textContent = 'Copy'), 1500);
    }
  };

  const title = meta?.title ?? 'Library';
  if (!meta || !load)
    return (
      <Screen title="Not found" back="/library" backLabel="Library">
        <EmptyState
          icon={<BookOpen size={40} aria-hidden="true" />}
          title="This page isn't in the Library"
          text={<span class="mono">{slug}</span>}
        />
      </Screen>
    );

  const toc = page && !(page instanceof Error) ? page.headings.filter((x) => x.depth === 2) : [];

  return (
    <Screen title={title} back="/library" backLabel="Library">
      <p class="t-footnote muted lib-meta">
        {meta.pack}
        {meta.tags.length > 0 && ` · ${meta.tags.join(', ')}`}
      </p>
      {page === null && <Loading label="Opening…" />}
      {page instanceof Error && (
        <p class="section-footer" role="alert">
          Couldn't load this page: {page.message}
        </p>
      )}
      {toc.length > 2 && (
        <nav class="chips lib-toc" aria-label="On this page">
          {toc.map((t) => (
            <button
              key={t.id}
              type="button"
              class="chip"
              onClick={() => {
                updateParams({ h: t.id });
                scrollTo(t.id, true);
              }}
            >
              {t.text}
            </button>
          ))}
        </nav>
      )}
      {page && !(page instanceof Error) && (
        <div
          ref={body}
          class="lib-body"
          onClick={(e) => void onClick(e)}
          dangerouslySetInnerHTML={{ __html: page.html }}
        />
      )}
    </Screen>
  );
}
