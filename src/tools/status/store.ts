/** Vendor list persistence (Dexie `statusVendors`). */
import { db, getSetting, setSetting } from '../../lib/storage';
import { DEFAULT_VENDORS, type VendorSeed } from './logic';

export const SEEDED_KEY = 'status-vendors-seeded';

let seeding: Promise<void> | null = null;

/** Seed the default vendors once; never again after the user edits or deletes them. */
export function ensureVendorsSeeded(): Promise<void> {
  seeding ??= (async () => {
    if (getSetting(SEEDED_KEY)) return;
    if ((await db.statusVendors.count()) === 0) {
      await db.statusVendors.bulkAdd(DEFAULT_VENDORS.map((v, order) => ({ ...v, order })));
    }
    setSetting(SEEDED_KEY, '1');
  })().finally(() => {
    seeding = null;
  });
  return seeding;
}

export async function addVendor(v: VendorSeed): Promise<number> {
  const last = await db.statusVendors.orderBy('order').last();
  return db.statusVendors.add({ ...v, order: (last?.order ?? -1) + 1 });
}

export async function reorderVendors(ids: number[]) {
  await db.transaction('rw', db.statusVendors, async () => {
    await Promise.all(ids.map((id, order) => db.statusVendors.update(id, { order })));
  });
}

/** Add back any default vendor that's missing (matched by name). */
export async function restoreDefaultVendors(): Promise<number> {
  const have = new Set((await db.statusVendors.toArray()).map((v) => v.name));
  const missing = DEFAULT_VENDORS.filter((v) => !have.has(v.name));
  for (const v of missing) await addVendor(v);
  return missing.length;
}
