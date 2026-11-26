/**
 * On-device storage. IndexedDB (Dexie, database "bitpocket") for user data; localStorage only
 * for small synchronous settings, always under the "bitpocket:" prefix because every Pages
 * site on the same github.io origin shares storage.
 */
import Dexie, { type Table } from 'dexie';

export const LS_PREFIX = 'bitpocket:';
export const DB_NAME = 'bitpocket';
export const HISTORY_LIMIT = 20;

// ---------- localStorage settings ----------

export function getSetting(key: string): string | null {
  try {
    return localStorage.getItem(LS_PREFIX + key);
  } catch {
    return null;
  }
}

export function setSetting(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(LS_PREFIX + key);
    else localStorage.setItem(LS_PREFIX + key, value);
  } catch {
    /* private mode or quota: settings simply don't persist */
  }
}

function allSettings(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(LS_PREFIX)) out[k.slice(LS_PREFIX.length)] = localStorage.getItem(k) ?? '';
    }
  } catch {
    /* ignore */
  }
  return out;
}

// ---------- IndexedDB ----------

export interface Favourite {
  toolId: string;
  order: number;
}

export interface HistoryEntry {
  id?: number;
  toolId: string;
  title: string;
  summary: string;
  href: string;
  at: number;
}

class BitPocketDB extends Dexie {
  favourites!: Table<Favourite, string>;
  history!: Table<HistoryEntry, number>;

  constructor() {
    super(DB_NAME);
    this.version(1).stores({
      favourites: 'toolId, order',
      history: '++id, at, toolId',
    });
  }
}

export const db = new BitPocketDB();

export async function listFavourites(): Promise<string[]> {
  return (await db.favourites.orderBy('order').toArray()).map((f) => f.toolId);
}

export async function setFavourites(ids: string[]): Promise<void> {
  await db.transaction('rw', db.favourites, async () => {
    await db.favourites.clear();
    await db.favourites.bulkPut(ids.map((toolId, order) => ({ toolId, order })));
  });
}

export async function toggleFavourite(toolId: string): Promise<string[]> {
  const ids = await listFavourites();
  const next = ids.includes(toolId) ? ids.filter((i) => i !== toolId) : [...ids, toolId];
  await setFavourites(next);
  return next;
}

export async function listHistory(): Promise<HistoryEntry[]> {
  return db.history.orderBy('at').reverse().limit(HISTORY_LIMIT).toArray();
}

/** Record a result; identical href replaces the older entry; keeps the newest 20. */
export async function addHistory(
  entry: Omit<HistoryEntry, 'id' | 'at'> & { at?: number },
): Promise<void> {
  await db.transaction('rw', db.history, async () => {
    await db.history.filter((h) => h.href === entry.href).delete();
    await db.history.add({ ...entry, at: entry.at ?? Date.now() });
    const keys = await db.history.orderBy('at').reverse().primaryKeys();
    if (keys.length > HISTORY_LIMIT) await db.history.bulkDelete(keys.slice(HISTORY_LIMIT));
  });
}

export async function clearHistory(): Promise<void> {
  await db.history.clear();
}

// ---------- Backup & restore ----------

export const BACKUP_FORMAT = 'bitpocket-backup';

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  app: string;
  settings: Record<string, string>;
  tables: { favourites: Favourite[]; history: HistoryEntry[] };
}

export async function exportBackup(app: string): Promise<Backup> {
  return {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    app,
    settings: allSettings(),
    tables: { favourites: await db.favourites.toArray(), history: await db.history.toArray() },
  };
}

export function validateBackup(x: unknown): Backup {
  const b = x as Partial<Backup> | null;
  if (!b || b.format !== BACKUP_FORMAT) throw new Error("This file isn't a BIT Pocket backup.");
  if (b.version !== 1) throw new Error(`Unsupported backup version ${String(b.version)}.`);
  const t = b.tables;
  if (!t || !Array.isArray(t.favourites) || !Array.isArray(t.history)) {
    throw new Error('The backup is missing its data tables.');
  }
  for (const f of t.favourites) {
    if (typeof f?.toolId !== 'string' || typeof f.order !== 'number')
      throw new Error('A favourite entry is malformed.');
  }
  for (const h of t.history) {
    if (typeof h?.toolId !== 'string' || typeof h.href !== 'string' || typeof h.at !== 'number') {
      throw new Error('A history entry is malformed.');
    }
  }
  if (b.settings && typeof b.settings !== 'object') throw new Error('Settings are malformed.');
  return b as Backup;
}

/** Replace on-device data with the backup's contents. */
export async function importBackup(x: unknown): Promise<void> {
  const b = validateBackup(x);
  await db.transaction('rw', db.favourites, db.history, async () => {
    await db.favourites.clear();
    await db.history.clear();
    await db.favourites.bulkPut(b.tables.favourites);
    await db.history.bulkPut(b.tables.history);
  });
  for (const [k, v] of Object.entries(b.settings ?? {})) {
    if (typeof v === 'string') setSetting(k, v);
  }
}
