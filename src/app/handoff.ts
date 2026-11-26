/**
 * In-memory handoff to the Show screen. Passwords must never go into the URL or storage,
 * so tools put text here and navigate to #/show; it's cleared once read.
 */
import { signal } from '@preact/signals';

export const showHandoff = signal<{ text: string; sensitive: boolean } | null>(null);

export function takeShowHandoff() {
  const v = showHandoff.value;
  showHandoff.value = null;
  return v;
}
