/** Quick links: pure helpers (URL validation, defaults, ordering). */
import { BIT_TOOLS_PORTAL_URL } from '../../app/brand';

export interface LinkDraft {
  name: string;
  url: string;
  icon?: string;
}

/** Icon names offered in the editor (mapped to Lucide components in icons.ts). */
export const LINK_ICON_NAMES = [
  'link',
  'globe',
  'shield',
  'users',
  'mail',
  'monitor',
  'server',
  'cloud',
  'wrench',
  'building',
  'key',
  'lifebuoy',
  'ticket',
  'database',
  'router',
  'file',
] as const;
export type LinkIconName = (typeof LINK_ICON_NAMES)[number];

export function isIconName(v: unknown): v is LinkIconName {
  return typeof v === 'string' && (LINK_ICON_NAMES as readonly string[]).includes(v);
}

/** Public defaults seeded on first run. Nothing client-specific. */
export const DEFAULT_LINKS: LinkDraft[] = [
  { name: 'Microsoft 365 admin center', url: 'https://admin.microsoft.com', icon: 'building' },
  { name: 'Microsoft Entra admin center', url: 'https://entra.microsoft.com', icon: 'users' },
  { name: 'Microsoft Intune admin center', url: 'https://intune.microsoft.com', icon: 'monitor' },
  { name: 'Exchange admin center', url: 'https://admin.exchange.microsoft.com', icon: 'mail' },
  { name: 'BIT Tools Portal', url: BIT_TOOLS_PORTAL_URL, icon: 'wrench' },
];

export type UrlCheck = { ok: true; url: string } | { ok: false; error: string };

/**
 * Accept only http(s) URLs. A bare host ("portal.example.com/path") gets https:// added;
 * any other scheme (javascript:, data:, file:, mailto:…) is rejected.
 */
export function normaliseUrl(input: string): UrlCheck {
  const s = input.trim();
  if (!s) return { ok: false, error: 'Enter a URL.' };
  if (/\s/.test(s)) return { ok: false, error: "A URL can't contain spaces." };
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(s);
  // "host:port" looks like a scheme; treat digits after the colon as a port.
  const hostPort = /^[a-z0-9.-]+:\d+(?:[/?#]|$)/i.test(s);
  const candidate = hasScheme && !hostPort ? s : `https://${s.replace(/^\/\//, '')}`;
  let u: URL;
  try {
    u = new URL(candidate);
  } catch {
    return { ok: false, error: "That doesn't look like a web address." };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:')
    return { ok: false, error: 'Only http:// and https:// links are allowed.' };
  if (!u.hostname || u.hostname.startsWith('.') || !/^[a-z0-9.\-[\]:]+$/i.test(u.hostname))
    return { ok: false, error: "That doesn't look like a web address." };
  if (u.username || u.password)
    return { ok: false, error: "Don't put a username or password in a link." };
  return { ok: true, url: u.href };
}

export function validateDraft(d: LinkDraft): { name?: string; url?: string } {
  const errs: { name?: string; url?: string } = {};
  if (!d.name.trim()) errs.name = 'Enter a name.';
  else if (d.name.trim().length > 80) errs.name = 'Keep the name under 80 characters.';
  const u = normaliseUrl(d.url);
  if (!u.ok) errs.url = u.error;
  return errs;
}

/** Host shown under the link name. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** Move one item; out-of-range moves return the list unchanged. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from < 0 || from >= out.length || to < 0 || to >= out.length || from === to) return out;
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x!);
  return out;
}
