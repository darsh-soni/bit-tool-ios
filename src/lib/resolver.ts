import { getSetting } from './storage';
import type { ResolverId } from './doh';

/** DNS-over-HTTPS resolver chosen in Settings. */
export function currentResolver(): ResolverId {
  return getSetting('resolver') === 'google' ? 'google' : 'cloudflare';
}
