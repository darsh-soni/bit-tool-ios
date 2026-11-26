/** Scanner helpers: de-duplication, history redaction, display. Pure, no DOM. */

export const DEDUPE_MS = 3000;
export const SCAN_HISTORY_LIMIT = 200;

/**
 * Returns a function that says whether a read is new. A value counts as a duplicate while it
 * was last seen less than `windowMs` ago; every sighting refreshes the window, so a code held
 * in front of the camera reads once, and reads again after it's been out of view.
 */
export function createDeduper(windowMs = DEDUPE_MS) {
  const seen = new Map<string, number>();
  return (text: string, format: string, now: number): boolean => {
    const key = `${format}\u0000${text}`;
    const last = seen.get(key);
    seen.set(key, now);
    for (const [k, t] of seen) if (now - t > windowMs * 4) seen.delete(k);
    return last === undefined || now - last >= windowMs;
  };
}

/** Wi-Fi QR payloads carry a password; history keeps the network but drops `P:`. */
export function redactForHistory(text: string): string {
  if (!/^WIFI:/i.test(text)) return text;
  // Split on unescaped ";" so an SSID like "a\;P:b" isn't mistaken for a password field.
  const fields = text.slice(5).match(/(?:\\.|[^;\\])+/g) ?? [];
  const kept = fields.filter((f) => !/^P:/i.test(f));
  return `${text.slice(0, 5)}${kept.map((f) => `${f};`).join('')};`;
}

export const isWifiPayload = (text: string): boolean => /^WIFI:/i.test(text.trim());

export function httpUrl(text: string): string | null {
  const t = text.trim();
  if (!/^https?:\/\/\S+$/i.test(t)) return null;
  try {
    const u = new URL(t);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "14:05" today, "Nov 25 14:05" otherwise (local time). */
export function formatWhen(at: number, now: number = Date.now()): string {
  const d = new Date(at);
  const n = new Date(now);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const sameDay =
    d.getFullYear() === n.getFullYear() &&
    d.getMonth() === n.getMonth() &&
    d.getDate() === n.getDate();
  if (sameDay) return time;
  const month = d.toLocaleString('en-CA', { month: 'short' });
  return `${month} ${d.getDate()} ${time}`;
}
