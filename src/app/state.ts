/** Reactive copies of on-device user data (favourites, recent results). */
import { signal } from '@preact/signals';
import {
  addHistory,
  clearHistory,
  listFavourites,
  listHistory,
  setFavourites,
  toggleFavourite,
  type HistoryEntry,
} from '../lib/storage';

export const favourites = signal<string[]>([]);
export const history = signal<HistoryEntry[]>([]);
export const storageError = signal<string | null>(null);

export async function loadUserData() {
  try {
    [favourites.value, history.value] = await Promise.all([listFavourites(), listHistory()]);
  } catch (e) {
    storageError.value = e instanceof Error ? e.message : String(e);
  }
}

export async function toggleFav(id: string) {
  favourites.value = await toggleFavourite(id);
}

export async function reorderFavs(ids: string[]) {
  favourites.value = ids;
  await setFavourites(ids);
}

export async function recordResult(entry: Omit<HistoryEntry, 'id' | 'at'>) {
  await addHistory(entry);
  history.value = await listHistory();
}

export async function clearRecent() {
  await clearHistory();
  history.value = [];
}
