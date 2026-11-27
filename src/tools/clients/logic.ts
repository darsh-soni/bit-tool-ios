/** Client quick cards: pure helpers (validation, search, secret guard, export). */
import type { ExportDoc } from '../../lib/export';
import type { ClientCard } from '../../lib/storage';

export type CardContact = ClientCard['contacts'][number];
export type CardLink = ClientCard['links'][number];
export type CardDraft = Omit<ClientCard, 'id' | 'updated'>;

export const emptyDraft = (): CardDraft => ({
  name: '',
  sites: '',
  contacts: [],
  systems: '',
  links: [],
  notes: '',
});

export const toDraft = (c: ClientCard): CardDraft => ({
  name: c.name,
  sites: c.sites ?? '',
  contacts: c.contacts.map((x) => ({ ...x })),
  systems: c.systems ?? '',
  links: c.links.map((x) => ({ ...x })),
  notes: c.notes,
});

/** A neutral example, only added when the user taps "Try". */
export const SAMPLE_CARD: CardDraft = {
  name: 'Example Co',
  sites: 'Main office: 100 Example St\nWarehouse (back entrance, buzzer 2)',
  contacts: [
    {
      name: 'Alex Example',
      role: 'Office manager',
      phone: '+1 555 0100',
      email: 'alex@example.com',
    },
  ],
  systems: 'Microsoft 365 Business Premium\nFirewall in the server closet\nNAS backups nightly',
  links: [{ name: 'Client portal', url: 'https://portal.example.com' }],
  notes: 'Parking at the back. Ask for Alex at reception.',
};

// ---------- Secret guard ----------

const SECRET_PATTERNS: { re: RegExp; hint: string }[] = [
  { re: /\bpass(?:word|wd|phrase|code)?\s*(?:is\b|[:=])/i, hint: 'password' },
  { re: /\bpwd?\s*(?:is\b|[:=])/i, hint: 'password' },
  { re: /\bpwd\b/i, hint: 'password' },
  {
    re: /\b(?:pin|psk|wpa2?\s*key|wi-?fi\s*key|network\s*key)\s*(?:is\b|[:=])/i,
    hint: 'Wi-Fi key or PIN',
  },
  {
    re: /\b(?:api[\s_-]?key|secret|token|client[\s_-]?secret)\s*(?:is\b|[:=])/i,
    hint: 'key or token',
  },
  {
    re: /\b(?:recovery\s*key|bitlocker\s*key|mfa\s*(?:code|seed)|backup\s*codes?)\b/i,
    hint: 'recovery key or MFA code',
  },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, hint: 'private key' },
];

/**
 * Soft guard: returns what the text seems to contain ("password", "key or token"…) or null.
 * Warns only; it never blocks saving.
 */
export function looksLikeSecret(text: string | undefined): string | null {
  if (!text) return null;
  for (const p of SECRET_PATTERNS) if (p.re.test(text)) return p.hint;
  return null;
}

/** Which fields trip the guard, e.g. [["Notes", "password"]]. */
export function secretWarnings(d: CardDraft): [field: string, hint: string][] {
  const out: [string, string][] = [];
  const check = (field: string, text: string | undefined) => {
    const h = looksLikeSecret(text);
    if (h) out.push([field, h]);
  };
  check('Sites', d.sites);
  check('Key systems', d.systems);
  check('Notes', d.notes);
  d.contacts.forEach((c, i) => check(`Contact ${i + 1}`, [c.name, c.role].join(' ')));
  return out;
}

// ---------- Links, phone, email ----------

/** Only http(s) links; a bare host gets https://. */
export function normaliseUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const s = raw.trim();
  if (!s) return { ok: false, error: 'Enter a URL.' };
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return { ok: false, error: `“${s}” isn't a valid URL.` };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:')
    return { ok: false, error: 'Only http:// and https:// links are allowed.' };
  if (!u.hostname) return { ok: false, error: `“${s}” has no host name.` };
  return { ok: true, url: u.href };
}

/** tel: link keeping a leading + and digits (plus extension as ;ext=). */
export function telHref(phone: string): string | null {
  const m = phone.trim().match(/^(.*?)(?:\s*(?:x|ext\.?|extension)\s*(\d+))?$/i);
  const main = (m?.[1] ?? '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  if (main.replace('+', '').length < 3) return null;
  return `tel:${main}${m?.[2] ? `;ext=${m[2]}` : ''}`;
}

export function mailHref(email: string): string | null {
  const e = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? `mailto:${e}` : null;
}

// ---------- Validation and cleaning ----------

export interface DraftErrors {
  name?: string;
  links?: string;
  emails?: string;
}

export function validateDraft(d: CardDraft): DraftErrors {
  const e: DraftErrors = {};
  if (!d.name.trim()) e.name = 'Enter the client name.';
  for (const l of d.links) {
    if (!l.url.trim() && !l.name.trim()) continue;
    const r = normaliseUrl(l.url);
    if (!r.ok) {
      e.links = r.error;
      break;
    }
  }
  const bad = d.contacts.find((c) => c.email?.trim() && !mailHref(c.email));
  if (bad) e.emails = `“${bad.email!.trim()}” isn't a valid email address.`;
  return e;
}

const opt = (s: string | undefined) => (s?.trim() ? s.trim() : undefined);

/** Trimmed card ready to store; drops empty contacts and links. Call after validateDraft. */
export function cleanDraft(d: CardDraft, now: number): Omit<ClientCard, 'id'> {
  const contacts = d.contacts
    .map((c) => {
      const out: CardContact = { name: c.name.trim() };
      const role = opt(c.role);
      const phone = opt(c.phone);
      const email = opt(c.email);
      if (role) out.role = role;
      if (phone) out.phone = phone;
      if (email) out.email = email;
      return out;
    })
    .filter((c) => c.name || c.role || c.phone || c.email);
  const links = d.links
    .filter((l) => l.url.trim() || l.name.trim())
    .map((l) => {
      const r = normaliseUrl(l.url);
      const url = r.ok ? r.url : l.url.trim();
      return { name: l.name.trim() || hostOf(url), url };
    });
  const card: Omit<ClientCard, 'id'> = {
    name: d.name.trim(),
    contacts,
    links,
    notes: d.notes.trim(),
    updated: now,
  };
  const sites = opt(d.sites);
  const systems = opt(d.systems);
  if (sites) card.sites = sites;
  if (systems) card.systems = systems;
  return card;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

// ---------- Search ----------

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Every word of the query must appear somewhere on the card. Name matches sort first. */
export function searchCards<T extends ClientCard>(cards: T[], query: string): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const sorted = [...cards].sort((a, b) => a.name.localeCompare(b.name));
  if (!words.length) return sorted;
  const hay = (c: ClientCard) =>
    fold(
      [
        c.name,
        c.sites,
        c.systems,
        c.notes,
        ...c.contacts.flatMap((x) => [x.name, x.role, x.phone, x.email]),
        ...c.links.flatMap((x) => [x.name, x.url]),
      ]
        .filter(Boolean)
        .join('\n'),
    );
  const inName = (c: ClientCard) => words.every((w) => fold(c.name).includes(w));
  return sorted
    .filter((c) => {
      const h = hay(c);
      return words.every((w) => h.includes(w));
    })
    .sort((a, b) => Number(inName(b)) - Number(inName(a)));
}

// ---------- Export ----------

export function contactLine(c: CardContact): string {
  return [c.name, c.role && `(${c.role})`, c.phone, c.email].filter(Boolean).join(' · ');
}

export function cardDoc(c: ClientCard): ExportDoc {
  const lines: string[] = [];
  const block = (title: string, body: string | undefined) => {
    if (!body?.trim()) return;
    lines.push(
      `${title}:`,
      ...body
        .trim()
        .split('\n')
        .map((l) => `  ${l}`),
    );
  };
  block('Sites', c.sites);
  if (c.contacts.length) lines.push('Contacts:', ...c.contacts.map((x) => `  ${contactLine(x)}`));
  block('Key systems', c.systems);
  if (c.links.length) lines.push('Links:', ...c.links.map((l) => `  ${l.name}: ${l.url}`));
  return {
    title: `Client card: ${c.name}`,
    results: lines.join('\n') || '(empty card)',
    notes: c.notes,
    date: new Date(c.updated),
  };
}
