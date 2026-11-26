/** Message templates persistence (Dexie `templates`) and remembered sender values. */
import { db, getSetting, setSetting, type MessageTemplate } from '../../lib/storage';
import { DEFAULT_TEMPLATES, rememberable, type TemplateDraft } from './logic';

export const SEEDED_KEY = 'templates-seeded';
export const VALUES_KEY = 'templates-values';

let seeding: Promise<void> | null = null;

/** Seed the examples once (first run only). */
export function ensureSeeded(): Promise<void> {
  seeding ??= (async () => {
    if (getSetting(SEEDED_KEY)) return;
    if ((await db.templates.count()) === 0)
      await db.templates.bulkAdd(DEFAULT_TEMPLATES.map((t, order) => ({ ...t, order })));
    setSetting(SEEDED_KEY, '1');
  })().finally(() => {
    seeding = null;
  });
  return seeding;
}

export async function listTemplates(): Promise<MessageTemplate[]> {
  await ensureSeeded();
  return db.templates.orderBy('order').toArray();
}

function clean(d: TemplateDraft) {
  return { name: d.name.trim(), body: d.body.replace(/\s+$/, '') };
}

export async function addTemplate(d: TemplateDraft): Promise<number> {
  const last = await db.templates.orderBy('order').last();
  return db.templates.add({ ...clean(d), order: (last?.order ?? -1) + 1 });
}

export async function updateTemplate(id: number, d: TemplateDraft) {
  await db.templates.update(id, clean(d));
}

export async function deleteTemplate(id: number) {
  await db.templates.delete(id);
}

export function loadRemembered(): Record<string, string> {
  try {
    const v = JSON.parse(getSetting(VALUES_KEY) ?? '{}') as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return rememberable(
      Object.fromEntries(
        Object.entries(v as Record<string, unknown>).filter(
          (e): e is [string, string] => typeof e[1] === 'string',
        ),
      ),
    );
  } catch {
    return {};
  }
}

/** Merge the non-sensitive sender values (tech_name…) into the remembered set. */
export function saveRemembered(values: Record<string, string>) {
  const next = { ...loadRemembered(), ...rememberable(values) };
  setSetting(VALUES_KEY, Object.keys(next).length ? JSON.stringify(next) : null);
}
