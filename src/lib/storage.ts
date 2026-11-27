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

/** Serial capture: a batch is a box, a site visit, a shipment… */
export interface SerialBatch {
  id?: number;
  name: string;
  /** Shipment / ticket reference used in the JSON manifest. */
  shipment?: string;
  created: number;
  updated: number;
}

export interface SerialItem {
  id?: number;
  batchId: number;
  serial: string;
  model: string;
  mac?: string;
  notes?: string;
  /** Downscaled JPEG data URL. */
  photo?: string;
  at: number;
}

export interface TimerSegment {
  start: number;
  end?: number;
}

/** Ticket timer: running when the last segment has no end. */
export interface TicketTimer {
  id?: number;
  ticket: string;
  notes: string;
  segments: TimerSegment[];
  created: number;
  archived?: boolean;
}

export interface QuickLink {
  id?: number;
  name: string;
  url: string;
  icon?: string;
  order: number;
}

export interface MessageTemplate {
  id?: number;
  name: string;
  body: string;
  order: number;
}

export interface Contact {
  id?: number;
  name: string;
  org?: string;
  phone: string;
  notes?: string;
  order: number;
}

export interface ScanRecord {
  id?: number;
  text: string;
  format: string;
  at: number;
}

// ---------- Phase 2 tables ----------

export interface ChecklistItem {
  text: string;
  done: boolean;
  note?: string;
}

/** A checklist in progress (from a template or ad hoc). */
export interface Checklist {
  id?: number;
  name: string;
  /** Free-text site or ticket reference. */
  site?: string;
  templateId?: number;
  items: ChecklistItem[];
  notes: string;
  created: number;
  updated: number;
}

export interface ChecklistTemplate {
  id?: number;
  name: string;
  items: string[];
  order: number;
}

export interface ClientCard {
  id?: number;
  name: string;
  sites?: string;
  contacts: { name: string; role?: string; phone?: string; email?: string }[];
  systems?: string;
  links: { name: string; url: string }[];
  notes: string;
  updated: number;
}

export interface IncidentEntry {
  at: number;
  text: string;
}

export interface Incident {
  id?: number;
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  client?: string;
  opened: number;
  closed?: number;
  entries: IncidentEntry[];
}

export interface SpeedRun {
  id?: number;
  /** Site label the user picked, e.g. "Main office". */
  site: string;
  at: number;
  downMbps?: number;
  upMbps?: number;
  latencyMs?: number;
  jitterMs?: number;
  /** Latency under load (download / upload), ms. */
  loadedDownMs?: number;
  loadedUpMs?: number;
  /** Approximate data used by the run, MB. */
  dataMB?: number;
  plan?: 'quick' | 'full';
  notes?: string;
}

export interface ReachList {
  id?: number;
  name: string;
  hosts: string[];
  order: number;
}

export interface StatusVendor {
  id?: number;
  name: string;
  /** Statuspage base URL (https://status.example.com) or any page for link-only vendors. */
  url: string;
  kind: 'statuspage' | 'link';
  order: number;
}

class BitPocketDB extends Dexie {
  favourites!: Table<Favourite, string>;
  history!: Table<HistoryEntry, number>;
  serialBatches!: Table<SerialBatch, number>;
  serialItems!: Table<SerialItem, number>;
  timers!: Table<TicketTimer, number>;
  links!: Table<QuickLink, number>;
  templates!: Table<MessageTemplate, number>;
  contacts!: Table<Contact, number>;
  scans!: Table<ScanRecord, number>;
  checklists!: Table<Checklist, number>;
  checklistTemplates!: Table<ChecklistTemplate, number>;
  clientCards!: Table<ClientCard, number>;
  incidents!: Table<Incident, number>;
  speedRuns!: Table<SpeedRun, number>;
  reachLists!: Table<ReachList, number>;
  statusVendors!: Table<StatusVendor, number>;

  constructor() {
    super(DB_NAME);
    this.version(1).stores({
      favourites: 'toolId, order',
      history: '++id, at, toolId',
    });
    this.version(2).stores({
      serialBatches: '++id, updated',
      serialItems: '++id, batchId, at',
      timers: '++id, ticket, created',
      links: '++id, order',
      templates: '++id, order',
      contacts: '++id, order, name',
      scans: '++id, at',
    });
    this.version(3).stores({
      checklists: '++id, updated',
      checklistTemplates: '++id, order',
      clientCards: '++id, name, updated',
      incidents: '++id, opened',
      speedRuns: '++id, at, site',
      reachLists: '++id, order',
      statusVendors: '++id, order',
    });
  }
}

export const db = new BitPocketDB();

/** Tables included in backups (everything the user entered). */
export const BACKUP_TABLES = [
  'favourites',
  'history',
  'serialBatches',
  'serialItems',
  'timers',
  'links',
  'templates',
  'contacts',
  'scans',
  'checklists',
  'checklistTemplates',
  'clientCards',
  'incidents',
  'speedRuns',
  'reachLists',
  'statusVendors',
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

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
  version: 1 | 2;
  exportedAt: string;
  app: string;
  settings: Record<string, string>;
  tables: Partial<Record<BackupTable, unknown[]>>;
}

export async function exportBackup(app: string): Promise<Backup> {
  const tables: Partial<Record<BackupTable, unknown[]>> = {};
  for (const t of BACKUP_TABLES) tables[t] = await db.table(t).toArray();
  return {
    format: BACKUP_FORMAT,
    version: 2,
    exportedAt: new Date().toISOString(),
    app,
    settings: allSettings(),
    tables,
  };
}

export function validateBackup(x: unknown): Backup {
  const b = x as Partial<Backup> | null;
  if (!b || b.format !== BACKUP_FORMAT) throw new Error("This file isn't a BIT Pocket backup.");
  if (b.version !== 1 && b.version !== 2)
    throw new Error(`Unsupported backup version ${String(b.version)}.`);
  const t = b.tables as Record<string, unknown> | undefined;
  if (!t || !Array.isArray(t.favourites) || !Array.isArray(t.history)) {
    throw new Error('The backup is missing its data tables.');
  }
  for (const [name, rows] of Object.entries(t)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(name))
      throw new Error(`Unknown table "${name}".`);
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== 'object')) {
      throw new Error(`Table "${name}" is malformed.`);
    }
  }
  for (const f of t.favourites as Favourite[]) {
    if (typeof f.toolId !== 'string' || typeof f.order !== 'number')
      throw new Error('A favourite entry is malformed.');
  }
  for (const h of t.history as HistoryEntry[]) {
    if (typeof h.toolId !== 'string' || typeof h.href !== 'string' || typeof h.at !== 'number') {
      throw new Error('A history entry is malformed.');
    }
  }
  if (b.settings && typeof b.settings !== 'object') throw new Error('Settings are malformed.');
  return b as Backup;
}

/** Replace on-device data with the backup's contents. Tables missing from the file are kept. */
export async function importBackup(x: unknown): Promise<void> {
  const b = validateBackup(x);
  const present = BACKUP_TABLES.filter((t) => Array.isArray(b.tables[t]));
  await db.transaction(
    'rw',
    present.map((t) => db.table(t)),
    async () => {
      for (const t of present) {
        await db.table(t).clear();
        await db.table(t).bulkPut(b.tables[t]!);
      }
    },
  );
  for (const [k, v] of Object.entries(b.settings ?? {})) {
    if (typeof v === 'string') setSetting(k, v);
  }
}

/** Delete every table, every bitpocket: setting and the offline packs cache. */
export async function eraseAll(): Promise<void> {
  await Promise.all(db.tables.map((t) => t.clear()));
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(LS_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
  if (typeof caches !== 'undefined') await caches.delete('bitpocket-packs').catch(() => false);
}
