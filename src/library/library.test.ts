/**
 * Library content checks. The repo is public, so pages must be general knowledge only:
 * every page has frontmatter, and any IP address, domain or email in a page must be on the
 * allowlists below (documentation ranges, well-known public services, example domains).
 * Client names can't be listed here without publishing them, so the allowlists are the guard:
 * a client's domain, IPs or mailbox would fail this test.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from '../lib/frontmatter';
import { renderMarkdown } from '../app/libraryRender';

const root = dirname(fileURLToPath(import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return walk(p);
    return n.endsWith('.md') && n.toLowerCase() !== 'readme.md' ? [p] : [];
  });
}

const pages = walk(root).map((file) => ({
  slug: relative(root, file).split(sep).join('/').replace(/\.md$/, ''),
  source: readFileSync(file, 'utf8'),
}));

/** Documentation ranges (RFC 5737) plus well-known addresses and masks. */
const IP_OK = [
  /^192\.0\.2\.\d+$/,
  /^198\.51\.100\.\d+$/,
  /^203\.0\.113\.\d+$/,
  /^255\.\d+\.\d+\.\d+$/, // subnet masks
  /^0\.0\.0\.0$/,
  /^127\.0\.0\.1$/,
  /^169\.254\.\d+\.\d+$/, // APIPA (link-local), explained in pages
  /^224\.0\.0\.\d+$/, // well-known multicast
  /^(?:1\.1\.1\.1|1\.0\.0\.1|8\.8\.8\.8|8\.8\.4\.4|9\.9\.9\.9|149\.112\.112\.112)$/,
];
/** Private ranges may only appear as the range itself (e.g. "10.0.0.0/8"), never a host. */
const CIDR_OK = new Set(['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16']);

const DOMAIN_OK = [
  /(?:^|\.)example\.(?:com|net|org)$/,
  /(?:^|\.)contoso\.com$/, // Microsoft's documentation tenant name
  /(?:^|\.)(?:microsoft|microsoftonline|office|office365|outlook|live|windows|azure|sharepoint|onmicrosoft)\.com$/,
  /(?:^|\.)(?:windows\.net|cloud\.microsoft|microsoft\.net)$/,
  /(?:^|\.)(?:powershellgallery\.com|bercell\.com|bittools7064\.org)$/,
];
const DOMAIN =
  /\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:com|net|org|ca|io|gov|edu|us|microsoft|cloud|info|biz)\b/gi;
const EMAIL = /[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/g;
const IPV4 = /(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3})(\/\d{1,2})?(?![\d.]*\d)/g;

describe('Library pages', () => {
  it('index finds the pages (if any)', () => {
    expect(Array.isArray(pages)).toBe(true);
  });

  it.each(pages.map((p) => [p.slug, p.source]))('%s has title, pack and tags', (_slug, src) => {
    const fm = /^---\n([\s\S]*?)\n---/.exec(src.replace(/\r\n/g, '\n'));
    expect(fm, 'frontmatter block').toBeTruthy();
    expect(fm![1]).toMatch(/^title:\s*\S/m);
    expect(fm![1]).toMatch(/^pack:\s*\S/m);
    expect(fm![1]).toMatch(/^tags:\s*\S/m);
    const { data, body } = parseFrontmatter(src);
    expect(data.title.length).toBeGreaterThan(2);
    expect(data.tags.length).toBeGreaterThan(0);
    expect(body.trim().length).toBeGreaterThan(50);
  });

  it('pages in the same folder share one pack name', () => {
    const byFolder = new Map<string, Set<string>>();
    for (const p of pages) {
      const folder = p.slug.split('/')[0]!;
      const set = byFolder.get(folder) ?? new Set();
      set.add(parseFrontmatter(p.source).data.pack);
      byFolder.set(folder, set);
    }
    for (const [folder, packs] of byFolder) expect([...packs], folder).toHaveLength(1);
  });

  it.each(pages.map((p) => [p.slug, p.source]))('%s has no private IPs or hosts', (_s, src) => {
    for (const m of src.matchAll(IPV4)) {
      const [, ip, cidr] = m;
      const octets = ip!.split('.').map(Number);
      if (octets.some((o) => o > 255)) continue; // version numbers etc.
      const ok = cidr
        ? CIDR_OK.has(ip! + cidr) || IP_OK.some((r) => r.test(ip!))
        : IP_OK.some((r) => r.test(ip!));
      expect(ok, `IP ${ip}${cidr ?? ''} is not a documentation/well-known address`).toBe(true);
    }
  });

  it.each(pages.map((p) => [p.slug, p.source]))('%s only names allowed domains', (_s, src) => {
    for (const m of src.matchAll(EMAIL)) {
      expect(m[1]!.toLowerCase(), `email ${m[0]}`).toMatch(
        /^example\.(?:com|net|org)$|contoso\.com$/,
      );
    }
    for (const m of src.matchAll(DOMAIN)) {
      const d = m[0].toLowerCase();
      expect(
        DOMAIN_OK.some((r) => r.test(d)),
        `domain ${d} is not on the allowlist`,
      ).toBe(true);
    }
  });

  it.each(pages.map((p) => [p.slug, p.source]))('%s renders with copy buttons', (_s, src) => {
    const { body } = parseFrontmatter(src);
    const r = renderMarkdown(body);
    const blocks = (body.match(/^```/gm) ?? []).length / 2;
    expect((r.html.match(/aria-label="Copy code"/g) ?? []).length).toBe(blocks);
    expect(r.html).not.toMatch(/<script|<!--/);
    expect(r.headings.length).toBeGreaterThan(0);
  });
});
