/** Fuzzy search over the tool registry and the Library index. Lazy-loaded with MiniSearch. */
import MiniSearch from 'minisearch';
import libraryIndex from 'virtual:library-index';
import { TOOLS } from './registry';

export interface SearchHit {
  type: 'tool' | 'library';
  id: string;
  title: string;
  summary: string;
  href: string;
  available: boolean;
}

interface Doc extends SearchHit {
  text: string;
}

let ms: MiniSearch<Doc> | undefined;
const docs = new Map<string, Doc>();

function index(): MiniSearch<Doc> {
  if (ms) return ms;
  ms = new MiniSearch<Doc>({
    fields: ['title', 'text', 'summary'],
    storeFields: ['id'],
    searchOptions: { prefix: true, fuzzy: 0.2, boost: { title: 3, text: 1.5 }, combineWith: 'AND' },
  });
  const all: Doc[] = [
    ...TOOLS.map((t) => ({
      type: 'tool' as const,
      id: `tool:${t.id}`,
      title: t.name,
      summary: t.summary,
      href: `#/${t.id}`,
      available: t.available,
      text: t.aliases.join(' '),
    })),
    ...libraryIndex.map((p) => ({
      type: 'library' as const,
      id: `lib:${p.slug}`,
      title: p.title,
      summary: p.pack,
      href: `#/library/${p.slug}`,
      available: true,
      text: [...p.tags, ...p.headings].join(' '),
    })),
  ];
  for (const d of all) docs.set(d.id, d);
  ms.addAll(all);
  return ms;
}

export function search(q: string, limit = 20): SearchHit[] {
  const query = q.trim();
  if (!query) return [];
  return index()
    .search(query)
    .slice(0, limit)
    .map((r) => {
      const { text: _text, ...hit } = docs.get(String(r.id))!;
      return hit;
    });
}
