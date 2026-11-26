/** Phone directory: number normalisation for tel: links, search and validation (pure). */

export interface ContactDraft {
  name: string;
  org?: string;
  phone: string;
  notes?: string;
}

const KEYPAD: Record<string, string> = {};
for (const [d, letters] of Object.entries({
  2: 'ABC',
  3: 'DEF',
  4: 'GHI',
  5: 'JKL',
  6: 'MNO',
  7: 'PQRS',
  8: 'TUV',
  9: 'WXYZ',
}))
  for (const l of letters) KEYPAD[l] = d;

/**
 * Number for a `tel:` href: keeps a leading +, digits, and `,` (pause) / `;` (wait).
 * "ext 12", "ext. 12", "x12" become ",12" (pause, then dial the extension).
 * A leading label ("Cell: …") is ignored. Letters after the first digit (vanity numbers like
 * 1-800-FLOWERS) become keypad digits when there are at least four real digits.
 * Returns null when there's nothing to dial, or when the number needs * or #, which iOS
 * refuses to dial from a web link (see telIssue).
 */
export function normaliseTel(raw: string): string | null {
  if (telIssue(raw)) return null;
  let s = raw.trim();
  const ext = EXT.exec(s);
  let tail = '';
  if (ext && /\d/.test(s.slice(0, ext.index))) {
    tail = ',' + ext[1];
    s = s.slice(0, ext.index);
  }
  // Drop a leading label ("Cell:", "Main") before deciding anything else.
  s = s.replace(/^[^\d+]*(?=[\d+])/, '');
  const plus = s.startsWith('+');
  const vanity = digitsOf(s).length >= 4;
  const body = s
    .toUpperCase()
    .replace(/[A-Z]/g, (c) => (vanity ? (KEYPAD[c] ?? '') : ''))
    .replace(/[^\d,;]/g, '');
  const out = (plus ? '+' : '') + body.replace(/^[,;]+/, '') + tail;
  return /\d/.test(out) ? out : null;
}

const EXT = /\s*(?:ext(?:ension)?\.?|x)\s*(\d+)\s*$/i;

/** Why a number can't become a tel: link, or null when it can. */
export function telIssue(raw: string): 'empty' | 'no-digits' | 'star-hash' | null {
  const s = raw.trim();
  if (!s) return 'empty';
  if (/[*#]/.test(s)) return 'star-hash';
  if (!/\d/.test(s)) return 'no-digits';
  return null;
}

export function telHref(raw: string): string | null {
  const n = normaliseTel(raw);
  return n ? `tel:${n}` : null;
}

export function digitsOf(s: string): string {
  return s.replace(/\D/g, '');
}

/** Case-insensitive match on name, org, notes; digit queries also match the number's digits. */
export function matchesContact(c: ContactDraft, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [c.name, c.org ?? '', c.notes ?? '', c.phone].join('\n').toLowerCase();
  if (q.split(/\s+/).every((w) => hay.includes(w))) return true;
  const qd = digitsOf(q);
  return qd.length >= 3 && /^[\d\s()+.-]+$/.test(q) && digitsOf(c.phone).includes(qd);
}

export function filterContacts<T extends ContactDraft>(list: readonly T[], query: string): T[] {
  return list
    .filter((c) => matchesContact(c, query))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
        (a.org ?? '').localeCompare(b.org ?? ''),
    );
}

export function validateContact(d: ContactDraft): { name?: string; phone?: string } {
  const e: { name?: string; phone?: string } = {};
  if (!d.name.trim()) e.name = 'Enter a name.';
  const issue = telIssue(d.phone);
  if (issue === 'empty') e.phone = 'Enter a phone number.';
  else if (issue === 'no-digits') e.phone = 'That number has no digits to dial.';
  return e;
}

/** Shown under the number when it can be saved but not dialled from a link. */
export function telWarning(raw: string): string | null {
  return telIssue(raw) === 'star-hash'
    ? "iPhone won't dial * or # from a link. You can save it, then copy the number and paste it into Phone."
    : null;
}
