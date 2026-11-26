import { BookOpen } from 'lucide-preact';
import pages from 'virtual:library-index';
import { Screen, Section, Row, EmptyState } from '../ui';

export function LibraryTab() {
  const packs = new Map<string, typeof pages>();
  for (const p of pages) packs.set(p.pack, [...(packs.get(p.pack) ?? []), p]);
  return (
    <Screen title="Library">
      {pages.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={40} aria-hidden="true" />}
          title="Library packs arrive in Phase 1"
          text="Ports and protocols, Windows shortcuts and Event IDs, Microsoft 365 PowerShell, cabling and Wi-Fi. All offline and searchable."
        />
      ) : (
        [...packs].map(([pack, list]) => (
          <Section key={pack} header={pack}>
            {list.map((p) => (
              <Row
                key={p.slug}
                href={`#/library/${p.slug}`}
                label={p.title}
                detail={p.tags.join(' · ')}
              />
            ))}
          </Section>
        ))
      )}
    </Screen>
  );
}
