/**
 * Minimal frontmatter parser for Library pages. Supports the subset we use:
 *   title: Ports and protocols
 *   pack: network
 *   tags: [ports, tcp, udp]
 * Runs at build time (Vite plugin) and in tests; no YAML dependency.
 */
export interface LibraryFrontmatter {
  title: string;
  pack: string;
  tags: string[];
}

export interface ParsedPage {
  data: LibraryFrontmatter;
  body: string;
  headings: string[];
}

function unquote(v: string): string {
  const t = v.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

export function parseFrontmatter(source: string): ParsedPage {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const raw: Record<string, string> = {};
  let body = text;
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (m) {
    body = text.slice(m[0].length);
    for (const line of m[1]!.split('\n')) {
      const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
      if (kv) raw[kv[1]!] = kv[2]!;
    }
  }
  let tags: string[] = [];
  const t = raw.tags?.trim();
  if (t) {
    const inner = t.startsWith('[') && t.endsWith(']') ? t.slice(1, -1) : t;
    tags = inner
      .split(',')
      .map(unquote)
      .filter((s) => s.length > 0);
  }
  const headings = [...body.matchAll(/^#{1,3}\s+(.+?)\s*#*\s*$/gm)].map((h) => h[1]!);
  return {
    data: {
      title: unquote(raw.title ?? '') || headings[0] || 'Untitled',
      pack: unquote(raw.pack ?? '') || 'general',
      tags,
    },
    body,
    headings,
  };
}
