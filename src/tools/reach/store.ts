/** Custom reachability lists (Dexie `reachLists`). Stored only on this device. */
import { db, type ReachList } from '../../lib/storage';
import { parseHostList } from './logic';

export const listCustom = (): Promise<ReachList[]> => db.reachLists.orderBy('order').toArray();

function clean(name: string, hostsText: string): { name: string; hosts: string[] } {
  const n = name.trim();
  if (!n) throw new Error('Give the list a name');
  const { hosts, errors } = parseHostList(hostsText);
  if (errors.length) throw new Error(`${errors[0]!.line}: ${errors[0]!.error}`);
  if (!hosts.length) throw new Error('Add at least one host');
  return { name: n, hosts };
}

export async function addList(name: string, hostsText: string): Promise<number> {
  const last = await db.reachLists.orderBy('order').last();
  return db.reachLists.add({ ...clean(name, hostsText), order: (last?.order ?? -1) + 1 });
}

export async function updateList(id: number, name: string, hostsText: string): Promise<void> {
  await db.reachLists.update(id, clean(name, hostsText));
}

export async function deleteList(id: number): Promise<void> {
  await db.reachLists.delete(id);
}
