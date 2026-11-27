/** Checklist persistence (Dexie `checklists`, `checklistTemplates`). */
import { db, getSetting, setSetting, type ChecklistTemplate } from '../../lib/storage';
import { DEFAULT_TEMPLATES } from './logic';

export const SEEDED_KEY = 'checklist-templates-seeded';

let seeding: Promise<void> | null = null;

/** Seed the generic templates once; never again after the user edits or deletes them. */
export function ensureTemplatesSeeded(): Promise<void> {
  seeding ??= (async () => {
    if (getSetting(SEEDED_KEY)) return;
    if ((await db.checklistTemplates.count()) === 0) {
      await db.checklistTemplates.bulkAdd(
        DEFAULT_TEMPLATES.map((t, order) => ({ ...t, items: [...t.items], order })),
      );
    }
    setSetting(SEEDED_KEY, '1');
  })().finally(() => {
    seeding = null;
  });
  return seeding;
}

export async function listTemplates(): Promise<ChecklistTemplate[]> {
  return db.checklistTemplates.orderBy('order').toArray();
}

export async function addTemplate(name: string): Promise<number> {
  const last = await db.checklistTemplates.orderBy('order').last();
  return db.checklistTemplates.add({ name, items: [], order: (last?.order ?? -1) + 1 });
}

/** Add any missing default templates back (matched by name). Returns how many were added. */
export async function restoreDefaultTemplates(): Promise<number> {
  const have = new Set((await listTemplates()).map((t) => t.name));
  const missing = DEFAULT_TEMPLATES.filter((t) => !have.has(t.name));
  const last = await db.checklistTemplates.orderBy('order').last();
  const base = (last?.order ?? -1) + 1;
  await db.checklistTemplates.bulkAdd(
    missing.map((t, i) => ({ ...t, items: [...t.items], order: base + i })),
  );
  return missing.length;
}

export async function reorderTemplates(ids: number[]) {
  await db.transaction('rw', db.checklistTemplates, async () => {
    await Promise.all(ids.map((id, order) => db.checklistTemplates.update(id, { order })));
  });
}
