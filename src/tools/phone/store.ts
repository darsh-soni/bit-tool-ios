/** Phone directory persistence (Dexie `contacts`). Ships empty. */
import { db, type Contact } from '../../lib/storage';
import type { ContactDraft } from './logic';

export function listContacts(): Promise<Contact[]> {
  return db.contacts.toArray();
}

function clean(d: ContactDraft) {
  const opt = (v?: string) => (v?.trim() ? v.trim() : undefined);
  return { name: d.name.trim(), org: opt(d.org), phone: d.phone.trim(), notes: opt(d.notes) };
}

export async function addContact(d: ContactDraft): Promise<number> {
  const last = await db.contacts.orderBy('order').last();
  return db.contacts.add({ ...clean(d), order: (last?.order ?? -1) + 1 });
}

export async function updateContact(id: number, d: ContactDraft) {
  await db.contacts.update(id, clean(d));
}

export async function deleteContact(id: number) {
  await db.contacts.delete(id);
}
