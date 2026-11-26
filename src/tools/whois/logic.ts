import { isIPv4, isIPv6, normaliseDomain, normaliseEmail } from '../../lib/detect';

export type Status = 'ok' | 'warn' | 'fail' | 'info';

export type WhoisTarget =
  | { kind: 'domain'; name: string; candidates: string[] }
  | { kind: 'ip'; ip: string }
  | { kind: 'invalid' };

/**
 * Work out what to ask RDAP for. Accepts a domain, host name, URL, email address or IP.
 * Host names get fallbacks (www.shop.example.com → shop.example.com → example.com) because
 * RDAP only knows registered domains and we don't ship the public suffix list.
 */
export function planWhois(input: string): WhoisTarget {
  let s = input.trim();
  if (!s) return { kind: 'invalid' };
  const bracket = /^\[([0-9a-f:.]+)\]$/i.exec(s);
  if (bracket && isIPv6(bracket[1]!)) return { kind: 'ip', ip: bracket[1]! };
  if (isIPv4(s) || isIPv6(s)) return { kind: 'ip', ip: s };
  const email = normaliseEmail(s);
  if (email) s = email.slice(email.lastIndexOf('@') + 1);
  else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    try {
      s = new URL(s).hostname;
    } catch {
      return { kind: 'invalid' };
    }
    if (isIPv4(s)) return { kind: 'ip', ip: s };
  }
  const name = normaliseDomain(s);
  if (!name) return { kind: 'invalid' };
  const labels = name.split('.');
  const candidates: string[] = [];
  for (let i = 0; i <= labels.length - 2; i++) candidates.push(labels.slice(i).join('.'));
  return { kind: 'domain', name, candidates };
}

const DAY = 86_400_000;

export interface ExpiryGrade {
  status: Status;
  days: number;
  text: string;
}

/** Days remaining until expiry: Fail if expired, Warn under 30 days. */
export function gradeExpiry(expires: string | undefined, now: Date): ExpiryGrade | null {
  if (!expires) return null;
  const t = Date.parse(expires);
  if (Number.isNaN(t)) return null;
  const days = Math.floor((t - now.getTime()) / DAY);
  if (t <= now.getTime())
    return {
      status: 'fail',
      days,
      text: `Expired ${-days === 0 ? 'today' : `${-days} day${-days === 1 ? '' : 's'} ago`}`,
    };
  const left = `${days} day${days === 1 ? '' : 's'} left`;
  return days < 30 ? { status: 'warn', days, text: left } : { status: 'ok', days, text: left };
}

/** YYYY-MM-DD from an RDAP timestamp (UTC date). */
export function formatDay(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? iso : new Date(t).toISOString().slice(0, 10);
}

/** EPP status codes (RFC 5731) and RDAP statuses (RFC 8056) in plain English. */
const STATUS_TEXT: Record<string, [label: string, text: string]> = {
  ok: ['OK', 'Normal; no restrictions.'],
  active: ['Active', 'Normal; no restrictions.'],
  inactive: ['Inactive', 'No nameservers are delegated, so the domain doesn’t resolve.'],
  clienttransferprohibited: [
    'Client transfer prohibited',
    'Registrar lock: it can’t be moved to another registrar. Good.',
  ],
  servertransferprohibited: [
    'Server transfer prohibited',
    'Registry lock on transfers (often a new registration or a dispute).',
  ],
  transferprohibited: ['Transfer prohibited', 'It can’t be moved to another registrar.'],
  clientupdateprohibited: [
    'Client update prohibited',
    'Registrar lock on changes to contacts and nameservers.',
  ],
  serverupdateprohibited: ['Server update prohibited', 'Registry lock on changes.'],
  updateprohibited: ['Update prohibited', 'Changes are locked.'],
  clientdeleteprohibited: ['Client delete prohibited', 'Registrar lock against deletion.'],
  serverdeleteprohibited: ['Server delete prohibited', 'Registry lock against deletion.'],
  deleteprohibited: ['Delete prohibited', 'It can’t be deleted.'],
  clientrenewprohibited: [
    'Client renew prohibited',
    'The registrar has blocked renewal (often billing or a dispute).',
  ],
  serverrenewprohibited: ['Server renew prohibited', 'The registry has blocked renewal.'],
  renewprohibited: ['Renew prohibited', 'Renewal is blocked.'],
  clienthold: [
    'Client hold',
    'Suspended by the registrar: not published in DNS, so the domain doesn’t resolve.',
  ],
  serverhold: [
    'Server hold',
    'Suspended by the registry: not published in DNS, so the domain doesn’t resolve.',
  ],
  pendingdelete: ['Pending delete', 'Being deleted; it may become available to register soon.'],
  redemptionperiod: [
    'Redemption period',
    'Expired and deleted; the registrar can still restore it, for a fee.',
  ],
  pendingrestore: ['Pending restore', 'Being restored from redemption.'],
  autorenewperiod: [
    'Auto-renew period',
    'Recently auto-renewed; the renewal can still be cancelled for a refund.',
  ],
  renewperiod: ['Renew period', 'Recently renewed.'],
  addperiod: ['Add period', 'Newly registered (grace period).'],
  transferperiod: ['Transfer period', 'Recently transferred to a new registrar.'],
  pendingtransfer: ['Pending transfer', 'A transfer to another registrar is in progress.'],
  pendingcreate: ['Pending create', 'Registration is being processed.'],
  pendingrenew: ['Pending renew', 'A renewal is being processed.'],
  pendingupdate: ['Pending update', 'A change is being processed.'],
  associated: ['Associated', 'Linked to other registry objects (normal).'],
  locked: ['Locked', 'Changes are locked.'],
  validated: ['Validated', 'Registrant details have been validated.'],
  removed: ['Removed', 'Some details have been removed from this response.'],
  obscured: ['Obscured', 'Some details are hidden (privacy).'],
  private: ['Private', 'Details are private.'],
  proxy: ['Proxy', 'Contact details are a privacy proxy.'],
};

export interface StatusInfo {
  raw: string;
  label: string;
  text: string;
}

export function explainStatus(raw: string): StatusInfo {
  const key = raw
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\s_-]+/g, '')
    .toLowerCase();
  const hit = STATUS_TEXT[key];
  return hit ? { raw, label: hit[0], text: hit[1] } : { raw, label: raw, text: 'Registry status.' };
}

const keyOf = (s: string) => s.replace(/[\s_-]+/g, '').toLowerCase();

export interface Graded {
  status: Status;
  summary: string;
  fix?: string;
}

export function gradeTransferLock(statuses: string[]): Graded {
  const keys = statuses.map(keyOf);
  const client = keys.includes('clienttransferprohibited');
  const server = keys.includes('servertransferprohibited') || keys.includes('transferprohibited');
  if (client || server)
    return {
      status: 'ok',
      summary: `Locked (${[client && 'registrar', server && 'registry'].filter(Boolean).join(' and ')}).`,
    };
  return {
    status: 'warn',
    summary: 'No transfer lock.',
    fix: 'Turn on the registrar’s transfer lock (clientTransferProhibited).',
  };
}

/** Hold or deletion states worth shouting about. */
export function gradeHolds(statuses: string[]): Graded | null {
  const keys = statuses.map(keyOf);
  const bad = ['clienthold', 'serverhold', 'redemptionperiod', 'pendingdelete', 'inactive'].filter(
    (k) => keys.includes(k),
  );
  if (!bad.length) return null;
  return {
    status: 'fail',
    summary: bad.map((k) => STATUS_TEXT[k]![0]).join(', '),
    fix: STATUS_TEXT[bad[0]!]![1],
  };
}

export function gradeDnssec(signed: boolean | undefined): Graded | null {
  if (signed === undefined) return null;
  return signed
    ? { status: 'ok', summary: 'Signed (DNSSEC delegation present).' }
    : { status: 'info', summary: 'Not signed.' };
}
