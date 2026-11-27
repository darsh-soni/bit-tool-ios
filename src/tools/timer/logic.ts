/**
 * Ticket timer maths. Time is always computed from stored timestamps, so a timer stays right
 * after iOS suspends or kills the app. Pure, no DOM; "days" are local calendar days.
 */

export interface Segment {
  start: number;
  end?: number;
}

export interface TimerLike {
  ticket: string;
  notes: string;
  segments: Segment[];
}

export type Rounding = 0 | 6 | 15;

const MIN = 60_000;

export const isRunning = (t: { segments: Segment[] }): boolean => {
  const last = t.segments[t.segments.length - 1];
  return !!last && last.end === undefined;
};

/** Total time across segments; an open segment counts up to `now`. */
export function elapsed(segments: Segment[], now: number): number {
  let ms = 0;
  for (const s of segments) ms += Math.max(0, (s.end ?? now) - s.start);
  return ms;
}

/** Start or resume: adds an open segment unless one is already running. */
export function startTimer(segments: Segment[], now: number): Segment[] {
  if (isRunning({ segments })) return segments;
  return [...segments, { start: now }];
}

/** Stop: closes the open segment (never before its start). */
export function stopTimer(segments: Segment[], now: number): Segment[] {
  if (!isRunning({ segments })) return segments;
  const last = segments[segments.length - 1]!;
  return [...segments.slice(0, -1), { start: last.start, end: Math.max(now, last.start) }];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date "YYYY-MM-DD". */
export function dateKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight at the start of a "YYYY-MM-DD" day, and of the next day (DST-safe). */
export function dayBounds(key: string): [number, number] {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()];
}

/** Split segments at local midnights: milliseconds per day key. */
export function splitByDay(segments: Segment[], now: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of segments) {
    const end = s.end ?? now;
    let a = s.start;
    while (a < end) {
      const key = dateKey(a);
      const next = Math.min(end, dayBounds(key)[1]);
      out.set(key, (out.get(key) ?? 0) + (next - a));
      a = next;
    }
  }
  return out;
}

/** Time a timer spent on one local day. */
export const msOnDay = (segments: Segment[], key: string, now: number): number =>
  splitByDay(segments, now).get(key) ?? 0;

/** Round up to the next increment in minutes (0 = exact). Zero stays zero. */
export function roundUp(ms: number, increment: Rounding): number {
  if (!increment || ms <= 0) return Math.max(0, ms);
  const step = increment * MIN;
  return Math.ceil(ms / step) * step;
}

/** "1:05:09" for a running clock. */
export function formatClock(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** "1h 05m", "7m", "0m" (minutes floored). */
export function formatHm(ms: number): string {
  const m = Math.floor(Math.max(0, ms) / MIN);
  const h = Math.floor(m / 60);
  return h ? `${h}h ${pad(m % 60)}m` : `${m}m`;
}

/** Decimal hours for time entry: "1.25". Exact values keep two decimals. */
export function formatHours(ms: number): string {
  return (Math.max(0, ms) / 3_600_000).toFixed(2);
}

export interface SummaryRow {
  ticket: string;
  notes: string;
  exact: number;
  rounded: number;
}

/** Per-ticket totals for one day (timers with the same ticket are combined). */
export function daySummary(
  timers: TimerLike[],
  key: string,
  rounding: Rounding,
  now: number,
): SummaryRow[] {
  const byTicket = new Map<string, { exact: number; notes: string[] }>();
  for (const t of timers) {
    const ms = msOnDay(t.segments, key, now);
    if (ms <= 0) continue;
    const k = t.ticket.trim() || '(no ticket)';
    const row = byTicket.get(k) ?? { exact: 0, notes: [] };
    row.exact += ms;
    if (t.notes.trim() && !row.notes.includes(t.notes.trim())) row.notes.push(t.notes.trim());
    byTicket.set(k, row);
  }
  return [...byTicket]
    .map(([ticket, r]) => ({
      ticket,
      notes: r.notes.join('; '),
      exact: r.exact,
      rounded: roundUp(r.exact, rounding),
    }))
    .sort((a, b) => a.ticket.localeCompare(b.ticket, 'en', { numeric: true }));
}

/** Plain text for pasting into time entry. */
export function summaryText(key: string, rows: SummaryRow[], rounding: Rounding): string {
  const head = rounding
    ? `Time for ${key} (rounded up to ${rounding} min per ticket)`
    : `Time for ${key} (exact)`;
  if (!rows.length) return `${head}\nNo time recorded.`;
  const lines = rows.map((r) => {
    let line = `#${r.ticket}  ${formatHours(r.rounded)} h`;
    if (rounding) line += `  (exact ${formatHm(r.exact)})`;
    if (r.notes) line += `  ${r.notes.replace(/\s*\n\s*/g, '; ')}`;
    return line;
  });
  const total = rows.reduce((n, r) => n + r.rounded, 0);
  const exact = rows.reduce((n, r) => n + r.exact, 0);
  lines.push(
    `Total ${formatHours(total)} h${rounding ? ` (exact ${formatHm(exact)})` : ` (${formatHm(exact)})`}`,
  );
  return [head, ...lines].join('\n');
}

/** "YYYY-MM-DDTHH:MM" for <input type="datetime-local"> in local time. */
export function toLocalInput(ts: number): string {
  const d = new Date(ts);
  return `${dateKey(ts)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Parse a datetime-local value (local time); null when empty or invalid. */
export function fromLocalInput(v: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(v);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number) as number[];
  const t = new Date(y!, mo! - 1, d!, h!, mi!, s || 0).getTime();
  return Number.isNaN(t) ? null : t;
}

/** Problems with an edited segment list, or null when it's valid. */
export function validateSegments(segments: Segment[], now: number): string | null {
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i]!;
    if (s.end === undefined && i !== segments.length - 1)
      return 'Only the last segment can be left running.';
    if (s.end !== undefined && s.end < s.start) return 'A segment ends before it starts.';
    if (s.start > now + MIN) return 'A segment starts in the future.';
    const prev = segments[i - 1];
    if (prev && prev.end !== undefined && s.start < prev.end) return 'Segments overlap.';
  }
  return null;
}

/** Keep segments in start order (after edits). */
export const sortSegments = (segments: Segment[]): Segment[] =>
  [...segments].sort((a, b) => a.start - b.start);
