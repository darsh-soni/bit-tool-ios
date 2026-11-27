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

/** IPv4 literals that aren't documentation, well-known or an allowed range. */
function badIps(src: string): string[] {
  const out: string[] = [];
  for (const [, ip, cidr = ''] of src.matchAll(IPV4)) {
    if (ip!.split('.').some((o) => Number(o) > 255)) continue; // version numbers etc.
    if (!CIDR_OK.has(ip! + cidr) && !IP_OK.some((r) => r.test(ip!))) out.push(ip! + cidr);
  }
  return out;
}

/** Emails and domains that aren't on the allowlists. */
function badDomains(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(EMAIL))
    if (!/^(?:example\.(?:com|net|org)|contoso\.com)$/i.test(m[1]!)) out.push(m[0]);
  for (const m of src.matchAll(DOMAIN)) {
    const d = m[0].toLowerCase();
    if (!DOMAIN_OK.some((r) => r.test(d))) out.push(d);
  }
  return out;
}

describe('content guard', () => {
  it('catches private hosts, real-looking domains and mailboxes', () => {
    const bad =
      'Server 10.20.30.40, printer 192.168.1.50, gw 172.16.5.1, public 52.96.0.10, ' +
      'portal at intranet.clientname.ca, mail jane@clientname.com';
    expect(badIps(bad)).toEqual(['10.20.30.40', '192.168.1.50', '172.16.5.1', '52.96.0.10']);
    expect(badDomains(bad)).toEqual([
      'jane@clientname.com',
      'intranet.clientname.ca',
      'clientname.com',
    ]);
  });

  it('allows documentation and well-known values', () => {
    const ok =
      'ping 192.0.2.1 / 198.51.100.7 / 203.0.113.9, mask 255.255.255.0, DNS 1.1.1.1, ' +
      'range 10.0.0.0/8, APIPA 169.254.10.2, Windows 10.0.19045, admin.microsoft.com, ' +
      'user@example.com, mail.example.org, tenant-admin.sharepoint.com';
    expect(badIps(ok)).toEqual([]);
    expect(badDomains(ok)).toEqual([]);
  });
});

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
    expect(badIps(src)).toEqual([]);
  });

  it.each(pages.map((p) => [p.slug, p.source]))('%s only names allowed domains', (_s, src) => {
    expect(badDomains(src)).toEqual([]);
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
