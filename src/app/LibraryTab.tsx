import { BookOpen, Search } from 'lucide-preact';
import pages from 'virtual:library-index';
import { Screen, Section, Row, EmptyState } from '../ui';

/** Packs listed first in this order; any other pack follows alphabetically. */
const PACK_ORDER = [
  'Ports and protocols',
  'Windows',
  'Microsoft 365 and Entra',
  'Cabling and Wi-Fi',
];

function packRank(p: string) {
  const i = PACK_ORDER.indexOf(p);
  return i === -1 ? PACK_ORDER.length : i;
}

export function LibraryTab() {
  const packs = new Map<string, typeof pages>();
  for (const p of pages) packs.set(p.pack, [...(packs.get(p.pack) ?? []), p]);
  const sorted = [...packs].sort(([a], [b]) => packRank(a) - packRank(b) || a.localeCompare(b));
  return (
    <Screen
      title="Library"
      actions={
        <a class="icon-btn" href="#/" aria-label="Search tools and Library">
          <Search size={22} aria-hidden="true" />
        </a>
      }
    >
      {pages.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={40} aria-hidden="true" />}
          title="No Library pages"
          text="Library packs are Markdown files bundled with the app."
        />
      ) : (
        sorted.map(([pack, list]) => (
          <Section key={pack} header={pack}>
            {list.map((p) => (
              <Row
                key={p.slug}
                href={`#/library/${p.slug}`}
                label={p.title}
                detail={p.tags.slice(0, 5).join(' · ')}
              />
            ))}
          </Section>
        ))
      )}
      {pages.length > 0 && (
        <p class="section-footer">
          Every page works offline. Search on Home covers page titles, tags and headings.
        </p>
      )}
    </Screen>
  );
}
