import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BIT_TOOLS_PORTAL_URL } from '../../app/brand';
import { db } from '../../lib/storage';
import {
  DEFAULT_LINKS,
  LINK_ICON_NAMES,
  hostOf,
  isIconName,
  moveItem,
  normaliseUrl,
  validateDraft,
} from './logic';
import { LINK_ICONS } from './icons';
import { addLink, deleteLink, loadLinks, reorderLinks, resetLinks, updateLink } from './store';

describe('normaliseUrl', () => {
  it.each([
    ['https://admin.microsoft.com', 'https://admin.microsoft.com/'],
    ['http://example.com/path?q=1#x', 'http://example.com/path?q=1#x'],
    ['  HTTPS://Example.COM/a  ', 'https://example.com/a'],
    ['portal.example.com/login', 'https://portal.example.com/login'],
    ['example.com:8443', 'https://example.com:8443/'],
    ['//example.org', 'https://example.org/'],
    ['192.0.2.10', 'https://192.0.2.10/'],
  ])('accepts %s', (input, out) => {
    expect(normaliseUrl(input)).toEqual({ ok: true, url: out });
  });

  it.each([
    '',
    '   ',
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,hi',
    'file:///etc/passwd',
    'mailto:help@example.com',
    'tel:+15555550100',
    'ftp://example.com',
    'https://exa mple.com',
    'https://user:pw@example.com',
    'https://',
  ])('rejects %j', (input) => {
    expect(normaliseUrl(input).ok).toBe(false);
  });
});

describe('validateDraft', () => {
  it('needs a name and a valid URL', () => {
    expect(validateDraft({ name: '', url: 'nope nope' })).toEqual({
      name: 'Enter a name.',
      url: "A URL can't contain spaces.",
    });
    expect(validateDraft({ name: 'x'.repeat(81), url: 'example.com' }).name).toMatch(/80/);
    expect(validateDraft({ name: 'Portal', url: 'example.com' })).toEqual({});
  });
});

describe('helpers', () => {
  it('hostOf', () => {
    expect(hostOf('https://admin.microsoft.com/#/users')).toBe('admin.microsoft.com');
    expect(hostOf('not a url')).toBe('not a url');
  });
  it('moveItem', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 2)).toEqual(['a', 'b']);
  });
  it('icon names all have a component', () => {
    for (const n of LINK_ICON_NAMES) expect(LINK_ICONS[n].icon).toBeTruthy();
    expect(isIconName('globe')).toBe(true);
    expect(isIconName('nope')).toBe(false);
  });
});

describe('defaults', () => {
  it('are exactly the five public links, all https and valid', () => {
    expect(DEFAULT_LINKS.map((l) => l.url)).toEqual([
      'https://admin.microsoft.com',
      'https://entra.microsoft.com',
      'https://intune.microsoft.com',
      'https://admin.exchange.microsoft.com',
      BIT_TOOLS_PORTAL_URL,
    ]);
    for (const l of DEFAULT_LINKS) {
      expect(normaliseUrl(l.url).ok).toBe(true);
      expect(isIconName(l.icon)).toBe(true);
    }
  });
});

describe('store', () => {
  const mem = new Map<string, string>();
  beforeEach(async () => {
    mem.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
      key: (i: number) => [...mem.keys()][i] ?? null,
      get length() {
        return mem.size;
      },
    });
    await db.links.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('seeds once, then respects user edits', async () => {
    let list = await loadLinks();
    expect(list.map((l) => l.name)).toEqual(DEFAULT_LINKS.map((l) => l.name));
    expect(mem.get('bitpocket:links-seeded')).toBe('1');

    await Promise.all(list.map((l) => deleteLink(l.id!)));
    list = await loadLinks();
    expect(list).toEqual([]); // not re-seeded
  });

  it('does not seed over existing data (e.g. a restored backup)', async () => {
    await db.links.add({ name: 'Mine', url: 'https://example.com/', order: 0 });
    const list = await loadLinks();
    expect(list.map((l) => l.name)).toEqual(['Mine']);
  });

  it('adds, updates, reorders and resets', async () => {
    await loadLinks();
    let list = await addLink({ name: ' Docs ', url: 'docs.example.com', icon: 'file' });
    const added = list.at(-1)!;
    expect(added).toMatchObject({ name: 'Docs', url: 'https://docs.example.com/', icon: 'file' });
    await expect(addLink({ name: 'Bad', url: 'javascript:alert(1)' })).rejects.toThrow();

    list = await updateLink(added.id!, { name: 'Docs 2', url: 'https://example.org' });
    expect(list.at(-1)!.name).toBe('Docs 2');

    const ids = list.map((l) => l.id!).reverse();
    list = await reorderLinks(ids);
    expect(list.map((l) => l.id)).toEqual(ids);

    list = await resetLinks();
    expect(list.map((l) => l.url)).toEqual(DEFAULT_LINKS.map((l) => l.url));
  });
});
