import type { Plugin } from 'vite';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from '../src/lib/frontmatter.ts';

const VIRTUAL = 'virtual:library-index';
const RESOLVED = '\0' + VIRTUAL;

function walk(dir: string): string[] {
  let out: string[] = [];
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out = out.concat(walk(p));
    else if (name.endsWith('.md') && name.toLowerCase() !== 'readme.md') out.push(p);
  }
  return out;
}

/**
 * Builds the Library index (metadata + headings, no page bodies) at build time so search
 * covers every page without shipping the Markdown in the initial bundle.
 */
export function libraryIndexPlugin(): Plugin {
  const root = fileURLToPath(new URL('../src/library', import.meta.url));
  return {
    name: 'bitpocket-library-index',
    resolveId(id) {
      return id === VIRTUAL ? RESOLVED : null;
    },
    load(id) {
      if (id !== RESOLVED) return null;
      const pages = walk(root)
        .sort()
        .map((file) => {
          this.addWatchFile(file);
          const { data, headings } = parseFrontmatter(readFileSync(file, 'utf8'));
          const slug = relative(root, file).split(sep).join('/').replace(/\.md$/, '');
          return { slug, ...data, headings };
        });
      return `export default ${JSON.stringify(pages)};`;
    },
  };
}
