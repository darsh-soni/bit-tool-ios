/** Vendor status board: Statuspage summary parsing and vendor list helpers (pure). */
import type { Status } from '../../ui';
import type { ExportDoc } from '../../lib/export';
import type { StatusVendor } from '../../lib/storage';

export type VendorSeed = Omit<StatusVendor, 'id' | 'order'>;

/**
 * Seeded once. `statuspage` only where the vendor's page is confirmed to be Atlassian
 * Statuspage (public /api/v2/summary.json); everything else opens as a link.
 */
export const DEFAULT_VENDORS: VendorSeed[] = [
  // Confirmed Statuspage; Cloudflare's rebuilt page keeps the v2 API "drop-in compatible".
  { name: 'Cloudflare', url: 'https://www.cloudflarestatus.com', kind: 'statuspage' },
  // Confirmed Statuspage (www.githubstatus.com/api/v2/summary.json).
  { name: 'GitHub', url: 'https://www.githubstatus.com', kind: 'statuspage' },
  // Service health needs an admin sign-in; this public page only covers major incidents.
  { name: 'Microsoft 365', url: 'https://status.cloud.microsoft', kind: 'link' },
  // verify: Datto products report here; not confirmed to be Statuspage, so link only.
  { name: 'Kaseya / Datto', url: 'https://status.kaseya.com', kind: 'link' },
  // verify: page confirmed; Statuspage API not confirmed, so link only.
  { name: 'Addigy', url: 'https://status.addigy.com', kind: 'link' },
  // Mimecast says its status page can't be queried by API.
  { name: 'Mimecast', url: 'https://status.mimecast.com', kind: 'link' },
  // verify: Zoom moved from status.zoom.us to www.zoomstatus.com (Aug 2025); API not confirmed.
  { name: 'Zoom', url: 'https://www.zoomstatus.com', kind: 'link' },
];

// ---------- Statuspage summary.json ----------

export type Indicator = 'none' | 'minor' | 'major' | 'critical' | 'maintenance';

interface RawUpdate {
  body?: string;
  status?: string;
  created_at?: string;
  updated_at?: string;
  display_at?: string;
}
interface RawIncident {
  name?: string;
  status?: string;
  impact?: string;
  shortlink?: string;
  updated_at?: string;
  created_at?: string;
  scheduled_for?: string;
  scheduled_until?: string;
  incident_updates?: RawUpdate[];
}
export interface RawSummary {
  page?: { name?: string; url?: string; updated_at?: string };
  status?: { indicator?: string; description?: string };
  components?: { name?: string; status?: string; group?: boolean; group_id?: string | null }[];
  incidents?: RawIncident[];
  scheduled_maintenances?: RawIncident[];
}

export interface Update {
  status: string;
  body: string;
  at?: number;
}

export interface IncidentInfo {
  name: string;
  status: string;
  impact: string;
  url?: string;
  latest?: Update;
}

export interface MaintenanceInfo {
  name: string;
  status: string;
  from?: number;
  until?: number;
  url?: string;
}

export interface Summary {
  indicator: Indicator;
  description: string;
  incidents: IncidentInfo[];
  maintenance: MaintenanceInfo[];
  /** Components that aren't operational. */
  degraded: { name: string; status: string }[];
  pageUpdated?: number;
}

const time = (s: string | undefined) => {
  if (!s) return undefined;
  const t = Date.parse(s);
  return Number.isNaN(t) ? undefined : t;
};

const INDICATORS: Indicator[] = ['none', 'minor', 'major', 'critical', 'maintenance'];

function latestUpdate(i: RawIncident): Update | undefined {
  const ups = (i.incident_updates ?? [])
    .map((u) => ({
      status: u.status ?? '',
      body: (u.body ?? '').trim(),
      at: time(u.display_at) ?? time(u.created_at) ?? time(u.updated_at),
    }))
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return ups[0];
}

/** Parse a Statuspage /api/v2/summary.json. Throws if it doesn't look like one. */
export function parseSummary(raw: unknown): Summary {
  const r = raw as RawSummary | null;
  if (!r || typeof r !== 'object' || !r.status || typeof r.status.indicator !== 'string') {
    throw new Error("This page didn't return a Statuspage summary.");
  }
  const ind = r.status.indicator as Indicator;
  const indicator: Indicator = INDICATORS.includes(ind) ? ind : 'minor';
  const incidents = (r.incidents ?? [])
    .filter((i) => i.status !== 'resolved' && i.status !== 'postmortem')
    .map((i) => {
      const out: IncidentInfo = {
        name: i.name?.trim() || 'Incident',
        status: i.status ?? '',
        impact: i.impact ?? 'none',
      };
      if (i.shortlink) out.url = i.shortlink;
      const latest = latestUpdate(i);
      if (latest) out.latest = latest;
      return out;
    });
  const maintenance = (r.scheduled_maintenances ?? [])
    .filter((m) => m.status !== 'completed')
    .map((m) => {
      const out: MaintenanceInfo = {
        name: m.name?.trim() || 'Maintenance',
        status: m.status ?? '',
      };
      const from = time(m.scheduled_for);
      const until = time(m.scheduled_until);
      if (from !== undefined) out.from = from;
      if (until !== undefined) out.until = until;
      if (m.shortlink) out.url = m.shortlink;
      return out;
    })
    .sort((a, b) => (a.from ?? 0) - (b.from ?? 0));
  const degraded = (r.components ?? [])
    .filter((c) => !c.group && c.status && c.status !== 'operational')
    .map((c) => ({ name: c.name ?? 'Component', status: c.status! }));
  const s: Summary = {
    indicator,
    description: r.status.description?.trim() || indicatorLabel(indicator),
    incidents,
    maintenance,
    degraded,
  };
  const pu = time(r.page?.updated_at);
  if (pu !== undefined) s.pageUpdated = pu;
  return s;
}

/** none → OK, minor → Warn, major/critical → Fail, maintenance → Info. */
export function indicatorStatus(i: Indicator): Status {
  switch (i) {
    case 'none':
      return 'ok';
    case 'minor':
      return 'warn';
    case 'major':
    case 'critical':
      return 'fail';
    case 'maintenance':
      return 'info';
  }
}

export function indicatorLabel(i: Indicator): string {
  return {
    none: 'Operational',
    minor: 'Minor issue',
    major: 'Major outage',
    critical: 'Critical outage',
    maintenance: 'Maintenance',
  }[i];
}

/** "partial_outage" → "Partial outage". */
export function humanise(s: string): string {
  const t = s.replace(/_/g, ' ').trim();
  return t ? t[0]!.toUpperCase() + t.slice(1) : t;
}

// ---------- URLs and vendor list ----------

/** Base URL of a Statuspage (origin only), or an error. Only https. */
export function normaliseBase(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const s = raw.trim();
  if (!s) return { ok: false, error: 'Enter the status page address.' };
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
  } catch {
    return { ok: false, error: `“${s}” isn't a valid address.` };
  }
  if (u.protocol !== 'https:') return { ok: false, error: 'Status pages must use https://.' };
  return { ok: true, url: u.origin };
}

/** Link-only vendors may keep a path; still https only. */
export function normaliseLink(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const b = normaliseBase(raw);
  if (!b.ok) return b;
  const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  return { ok: true, url: u.pathname === '/' && !u.search ? u.origin : u.href };
}

export function summaryUrl(base: string): string {
  const b = normaliseBase(base);
  return `${b.ok ? b.url : base.replace(/\/+$/, '')}/api/v2/summary.json`;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export interface VendorDraft {
  name: string;
  url: string;
  kind: StatusVendor['kind'];
}

export function validateVendor(d: VendorDraft): { name?: string; url?: string } {
  const e: { name?: string; url?: string } = {};
  if (!d.name.trim()) e.name = 'Enter a name.';
  const r = d.kind === 'statuspage' ? normaliseBase(d.url) : normaliseLink(d.url);
  if (!r.ok) e.url = r.error;
  return e;
}

export function cleanVendor(d: VendorDraft): VendorSeed {
  const r = d.kind === 'statuspage' ? normaliseBase(d.url) : normaliseLink(d.url);
  return { name: d.name.trim(), url: r.ok ? r.url : d.url.trim(), kind: d.kind };
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x!);
  return next;
}

// ---------- Board summary / export ----------

export type VendorResult =
  | { state: 'loading' }
  | { state: 'ok'; summary: Summary; ms: number; at: number }
  | { state: 'error'; message: string; at: number };

export function boardCounts(results: (VendorResult | undefined)[]) {
  let ok = 0;
  let issues = 0;
  let errors = 0;
  for (const r of results) {
    if (r?.state === 'ok') {
      if (r.summary.indicator === 'none') ok++;
      else issues++;
    } else if (r?.state === 'error') errors++;
  }
  return { ok, issues, errors };
}

export function boardLine(
  v: Pick<StatusVendor, 'name' | 'url' | 'kind'>,
  r?: VendorResult,
): string {
  if (v.kind === 'link') return `${v.name}: check ${v.url}`;
  if (!r || r.state === 'loading') return `${v.name}: not checked`;
  if (r.state === 'error') return `${v.name}: couldn't check (${r.message})`;
  const s = r.summary;
  const lines = [`${v.name}: ${indicatorLabel(s.indicator)}, ${s.description}`];
  for (const i of s.incidents)
    lines.push(
      `  - ${i.name} (${humanise(i.status)})${i.latest?.body ? `: ${firstLine(i.latest.body)}` : ''}`,
    );
  for (const m of s.maintenance) lines.push(`  - Maintenance: ${m.name} (${humanise(m.status)})`);
  return lines.join('\n');
}

export function firstLine(s: string, max = 160): string {
  const l = s.split(/\n/)[0]!.trim();
  return l.length > max ? `${l.slice(0, max - 1)}…` : l;
}

export function boardDoc(
  vendors: StatusVendor[],
  results: Map<number, VendorResult>,
  now: number,
): ExportDoc {
  return {
    title: 'Vendor status',
    results: vendors.map((v) => boardLine(v, results.get(v.id!))).join('\n'),
    provider: 'Vendor status pages (Statuspage summary.json)',
    date: new Date(now),
  };
}

/** "just now", "5 min ago", "2 h ago", else local date/time. */
export function ago(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' });
}
