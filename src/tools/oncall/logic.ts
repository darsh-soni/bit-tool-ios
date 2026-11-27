/** On-call incident log: pure helpers (durations, sorting, handover, export). Local time. */
import type { Status } from '../../ui';
import { formatDate, type ExportDoc } from '../../lib/export';
import type { Incident } from '../../lib/storage';

export type Severity = Incident['severity'];

export const SEVERITIES: { value: Severity; label: string; status: Status }[] = [
  { value: 'low', label: 'Low', status: 'info' },
  { value: 'medium', label: 'Medium', status: 'warn' },
  { value: 'high', label: 'High', status: 'fail' },
  { value: 'critical', label: 'Critical', status: 'fail' },
];

const RANK: Record<Severity, number> = { low: 0, medium: 1, high: 2, critical: 3 };

export const severityMeta = (s: Severity) => SEVERITIES.find((x) => x.value === s)!;

export const isOpen = (i: Pick<Incident, 'closed'>) => i.closed === undefined;

export function newIncident(
  d: { title: string; severity: Severity; client?: string; firstEntry?: string },
  now: number,
): Omit<Incident, 'id'> {
  const inc: Omit<Incident, 'id'> = {
    title: d.title.trim() || 'Incident',
    severity: d.severity,
    opened: now,
    entries: d.firstEntry?.trim() ? [{ at: now, text: d.firstEntry.trim() }] : [],
  };
  const client = d.client?.trim();
  if (client) inc.client = client;
  return inc;
}

/** Append an entry (kept in time order). Empty text is ignored. */
export function addEntry<T extends Pick<Incident, 'entries'>>(
  inc: T,
  text: string,
  now: number,
): T {
  const t = text.trim();
  if (!t) return inc;
  return { ...inc, entries: [...inc.entries, { at: now, text: t }].sort((a, b) => a.at - b.at) };
}

export function closeIncident<T extends Incident | Omit<Incident, 'id'>>(
  inc: T,
  now: number,
  note?: string,
): T {
  if (!isOpen(inc)) return inc;
  const withNote = note?.trim() ? addEntry(inc, `Closed: ${note.trim()}`, now) : inc;
  return { ...withNote, closed: now };
}

export function reopenIncident<T extends Incident | Omit<Incident, 'id'>>(inc: T, now: number): T {
  if (isOpen(inc)) return inc;
  const { closed: _c, ...rest } = inc;
  return addEntry(rest as T, 'Reopened', now);
}

export function durationMs(inc: Pick<Incident, 'opened' | 'closed'>, now: number): number {
  return Math.max(0, (inc.closed ?? now) - inc.opened);
}

/** "45 min", "2 h 05 min", "3 d 4 h". */
export function formatDuration(ms: number): string {
  const totalMin = Math.floor(ms / 60_000);
  if (totalMin < 1) return '< 1 min';
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d) return `${d} d${h ? ` ${h} h` : ''}`;
  if (h) return `${h} h ${String(m).padStart(2, '0')} min`;
  return `${m} min`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local "2026-11-27 09:05". */
export function formatStamp(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Local "09:05" when on the same day as `now`, else "2026-11-26 09:05". */
export function formatTime(t: number, now: number): string {
  const a = new Date(t);
  const b = new Date(now);
  const sameDay =
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  return sameDay ? `${pad(a.getHours())}:${pad(a.getMinutes())}` : formatStamp(t);
}

export const latestEntry = (inc: Pick<Incident, 'entries'>) =>
  inc.entries.length ? inc.entries[inc.entries.length - 1] : undefined;

/** Open first (most severe, then newest), then closed (most recently closed first). */
export function sortIncidents<T extends Incident>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const ao = isOpen(a);
    const bo = isOpen(b);
    if (ao !== bo) return ao ? -1 : 1;
    if (ao) return RANK[b.severity] - RANK[a.severity] || b.opened - a.opened;
    return (b.closed ?? 0) - (a.closed ?? 0);
  });
}

// ---------- Handover ----------

export const RANGES = [
  { value: '8', label: '8 h' },
  { value: '12', label: '12 h' },
  { value: '24', label: '24 h' },
  { value: '168', label: '7 days' },
] as const;
export type RangeHours = (typeof RANGES)[number]['value'];

export interface Handover {
  from: number;
  to: number;
  /** Open at the end of the range (opened before `to`, not closed by then). */
  open: Incident[];
  /** Closed within the range. */
  closed: Incident[];
}

export function handover(list: Incident[], from: number, to: number): Handover {
  const open = list.filter((i) => i.opened <= to && (i.closed === undefined || i.closed > to));
  const closed = list.filter((i) => i.closed !== undefined && i.closed >= from && i.closed <= to);
  return { from, to, open: sortIncidents(open), closed: sortIncidents(closed) };
}

const label = (i: Incident) =>
  `[${severityMeta(i.severity).label}] ${i.title}${i.client ? ` (${i.client})` : ''}`;

export function handoverText(h: Handover): string {
  const out = [`Handover ${formatStamp(h.from)} to ${formatStamp(h.to)}`];
  out.push('', `Open (${h.open.length})`);
  if (!h.open.length) out.push('  None');
  for (const i of h.open) {
    out.push(`  - ${label(i)}, open ${formatDuration(durationMs({ opened: i.opened }, h.to))}`);
    const last = [...i.entries].filter((e) => e.at <= h.to).pop();
    out.push(`    Latest: ${last ? `${formatStamp(last.at)} ${last.text}` : 'no entries yet'}`);
  }
  out.push('', `Closed (${h.closed.length})`);
  if (!h.closed.length) out.push('  None');
  for (const i of h.closed)
    out.push(
      `  - ${label(i)}, closed ${formatStamp(i.closed!)} after ${formatDuration(durationMs(i, h.to))}`,
    );
  return out.join('\n');
}

export function handoverDoc(h: Handover): ExportDoc {
  return { title: 'On-call handover', results: handoverText(h), date: new Date(h.to) };
}

// ---------- One incident ----------

export function incidentDoc(i: Incident, now: number): ExportDoc {
  const inputs: [string, string][] = [['Severity', severityMeta(i.severity).label]];
  if (i.client) inputs.push(['Client', i.client]);
  inputs.push(['Opened', formatDate(new Date(i.opened))]);
  if (i.closed !== undefined) inputs.push(['Closed', formatDate(new Date(i.closed))]);
  inputs.push([isOpen(i) ? 'Open for' : 'Duration', formatDuration(durationMs(i, now))]);
  return {
    title: `Incident: ${i.title}`,
    inputs,
    results: i.entries.length
      ? i.entries.map((e) => `${formatStamp(e.at)}  ${e.text}`).join('\n')
      : '(no entries)',
    date: new Date(now),
  };
}
