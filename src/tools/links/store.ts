/** Quick links persistence (Dexie `links`) plus a signal Home and the editor share. */
import { signal } from '@preact/signals';
import { db, getSetting, setSetting, type QuickLink } from '../../lib/storage';
import { DEFAULT_LINKS, normaliseUrl, type LinkDraft } from './logic';

export const SEEDED_KEY = 'links-seeded';
export const links = signal<QuickLink[] | null>(null);

let seeding: Promise<void> | null = null;

/** Seed the public defaults once (first run only); never re-seed after the user edits. */
export function ensureSeeded(): Promise<void> {
  seeding ??= (async () => {
    if (getSetting(SEEDED_KEY)) return;
    if ((await db.links.count()) === 0) await writeDefaults();
    setSetting(SEEDED_KEY, '1');
  })().finally(() => {
    seeding = null;
  });
  return seeding;
}

async function writeDefaults() {
  await db.links.bulkAdd(DEFAULT_LINKS.map((d, order) => ({ ...d, order })));
}

export async function loadLinks(): Promise<QuickLink[]> {
  await ensureSeeded();
  const list = await db.links.orderBy('order').toArray();
  links.value = list;
  return list;
}

function clean(d: LinkDraft) {
  const u = normaliseUrl(d.url);
  if (!u.ok) throw new Error(u.error);
  return { name: d.name.trim(), url: u.url, icon: d.icon || undefined };
}

export async function addLink(d: LinkDraft) {
  const last = await db.links.orderBy('order').last();
  await db.links.add({ ...clean(d), order: (last?.order ?? -1) + 1 });
  return loadLinks();
}

export async function updateLink(id: number, d: LinkDraft) {
  await db.links.update(id, clean(d));
  return loadLinks();
}

export async function deleteLink(id: number) {
  await db.links.delete(id);
  return loadLinks();
}

export async function reorderLinks(ids: number[]) {
  await db.transaction('rw', db.links, async () => {
    await Promise.all(ids.map((id, order) => db.links.update(id, { order })));
  });
  return loadLinks();
}

export async function resetLinks() {
  await db.transaction('rw', db.links, async () => {
    await db.links.clear();
    await writeDefaults();
  });
  setSetting(SEEDED_KEY, '1');
  return loadLinks();
}
