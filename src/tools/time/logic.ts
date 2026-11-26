/** Time converter: Unix ↔ ISO, America/Toronto ↔ UTC (DST via Intl), durations. Pure. */

export const TORONTO = 'America/Toronto';
export type InputZone = 'toronto' | 'utc';
export const ZONE_ID: Record<InputZone, string> = { toronto: TORONTO, utc: 'UTC' };

export interface Parsed {
  ms: number;
  /** How the input was read, e.g. "Unix seconds (10 digits)". */
  how: string;
  /** Set when a wall-clock time fell in a DST gap or overlap. */
  dst?: 'gap' | 'overlap';
}

// ---------- Zone maths ----------

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      era: 'short',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export interface Wall {
  year: number;
  month: number; // 1–12
  day: number;
  hour: number;
  minute: number;
  second: number;
  ms?: number;
}

/** Wall-clock fields of an instant in a time zone. */
export function wallClock(ms: number, tz: string): Wall {
  const p: Record<string, string> = {};
  for (const x of partsFormatter(tz).formatToParts(new Date(ms))) p[x.type] = x.value;
  let year = Number(p.year);
  if (p.era === 'BC' || p.era === 'B') year = 1 - year;
  return {
    year,
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour) % 24,
    minute: Number(p.minute),
    second: Number(p.second),
    ms: ((ms % 1000) + 1000) % 1000,
  };
}

function wallToUtcMs(w: Wall): number {
  const d = new Date(0);
  d.setUTCFullYear(w.year, w.month - 1, w.day);
  d.setUTCHours(w.hour, w.minute, w.second, w.ms ?? 0);
  return d.getTime();
}

/** Offset of the zone from UTC at an instant, in minutes (Toronto winter: -300). */
export function offsetMinutes(ms: number, tz: string): number {
  const w = wallClock(ms, tz);
  return Math.round((wallToUtcMs({ ...w, ms: 0 }) - (ms - (w.ms ?? 0))) / 60000);
}

const sameWall = (a: Wall, b: Wall) =>
  a.year === b.year &&
  a.month === b.month &&
  a.day === b.day &&
  a.hour === b.hour &&
  a.minute === b.minute &&
  a.second === b.second;

/**
 * Convert a wall-clock time in `tz` to an instant. In a DST overlap (fall back) the earlier
 * instant is returned with dst "overlap"; in a gap (spring forward) the time is moved forward
 * by the gap, like a clock would, with dst "gap".
 */
export function zonedToUtc(w: Wall, tz: string): { ms: number; dst?: 'gap' | 'overlap' } {
  const guess = wallToUtcMs(w);
  const H12 = 12 * 3600_000;
  const before = offsetMinutes(guess - H12, tz);
  const after = offsetMinutes(guess + H12, tz);
  const cands = [...new Set([before, after])].map((o) => guess - o * 60000);
  const valid = cands.filter((c) => sameWall(wallClock(c, tz), w)).sort((a, b) => a - b);
  if (valid.length === 2) return { ms: valid[0]!, dst: 'overlap' };
  if (valid.length === 1) return { ms: valid[0]! };
  return { ms: guess - before * 60000, dst: 'gap' };
}

// ---------- Formatting ----------

const pad = (n: number, l = 2) => String(Math.abs(n)).padStart(l, '0');

export function formatOffset(min: number): string {
  const sign = min < 0 ? '-' : '+';
  return `${sign}${pad(Math.trunc(Math.abs(min) / 60))}:${pad(Math.abs(min) % 60)}`;
}

/** "2023-11-14 17:13:20 EST (UTC-05:00)" */
export function formatInZone(ms: number, tz: string, withMs = false): string {
  const w = wallClock(ms, tz);
  const off = offsetMinutes(ms, tz);
  const abbr = zoneAbbr(ms, tz);
  const frac = withMs ? `.${pad(w.ms ?? 0, 3)}` : '';
  const date = `${w.year < 0 ? '-' : ''}${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`;
  const time = `${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}${frac}`;
  if (tz === 'UTC') return `${date} ${time} UTC`;
  return `${date} ${time} ${abbr ? `${abbr} ` : ''}(UTC${formatOffset(off)})`;
}

export function zoneAbbr(ms: number, tz: string): string {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' })
    .formatToParts(new Date(ms))
    .find((x) => x.type === 'timeZoneName')?.value;
  return p && !/^GMT|^UTC/.test(p) ? p : '';
}

/** ISO 8601 with the zone's offset, e.g. 2023-11-14T12:13:20-05:00. */
export function isoWithOffset(ms: number, tz: string): string {
  const w = wallClock(ms, tz);
  const off = offsetMinutes(ms, tz);
  const frac = ms % 1000 ? `.${pad(w.ms ?? 0, 3)}` : '';
  return `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}${frac}${off === 0 ? 'Z' : formatOffset(off)}`;
}

/** "in 3 days", "2 hours ago", "just now". */
export function relative(ms: number, now: number): string {
  const d = ms - now;
  const a = Math.abs(d);
  if (a < 45_000) return 'just now';
  const units: [number, string][] = [
    [365.25 * 86400_000, 'year'],
    [30.44 * 86400_000, 'month'],
    [86400_000, 'day'],
    [3600_000, 'hour'],
    [60_000, 'minute'],
  ];
  for (const [size, name] of units) {
    if (a >= size * 0.95 || name === 'minute') {
      const n = Math.max(1, Math.round(a / size));
      const s = `${n} ${name}${n === 1 ? '' : 's'}`;
      return d < 0 ? `${s} ago` : `in ${s}`;
    }
  }
  return '';
}

// ---------- Parsing ----------

const MAX_MS = 8.64e15;

/** Unix time: up to 11 digits = seconds, 12+ digits = milliseconds. Decimal seconds allowed. */
export function parseUnix(s: string): Parsed | null {
  const t = s.trim();
  const m = /^(-?)(\d{1,16})(?:\.(\d{1,9}))?$/.exec(t);
  if (!m) return null;
  const digits = m[2]!.replace(/^0+(?=\d)/, '');
  const neg = m[1] === '-';
  if (digits.length >= 12 && !m[3]) {
    const ms = Number(digits) * (neg ? -1 : 1);
    return Math.abs(ms) <= MAX_MS
      ? { ms, how: `Unix milliseconds (${digits.length} digits)` }
      : null;
  }
  const secs = Number(`${digits}${m[3] ? `.${m[3]}` : ''}`) * (neg ? -1 : 1);
  const ms = Math.round(secs * 1000);
  return Math.abs(ms) <= MAX_MS ? { ms, how: `Unix seconds (${digits.length} digits)` } : null;
}

/**
 * Accepts Unix seconds/ms, ISO 8601 with Z or an offset, or a date/time without a zone
 * ("2026-03-08 02:30", "2026-03-08T14:05:09") read in `zone`.
 */
export function parseTime(input: string, zone: InputZone): Parsed | null {
  const s = input.trim();
  if (!s) return null;
  const unix = parseUnix(s);
  if (unix) return unix;

  const m =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*(Z|UTC|GMT|[+-]\d{2}(?::?\d{2})?)?$/i.exec(
      s,
    );
  if (!m) return null;
  const w: Wall = {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4] ?? 0),
    minute: Number(m[5] ?? 0),
    second: Number(m[6] ?? 0),
    ms: m[7] ? Math.round(Number(`0.${m[7]}`) * 1000) : 0,
  };
  const dim = new Date(Date.UTC(w.year, w.month, 0)).getUTCDate();
  if (
    w.month < 1 ||
    w.month > 12 ||
    w.day < 1 ||
    w.day > dim ||
    w.hour > 23 ||
    w.minute > 59 ||
    w.second > 59
  )
    return null;
  const z = m[8];
  if (z) {
    let off = 0;
    if (/^[+-]/.test(z)) {
      const d = z.replace(':', '');
      const hh = Number(d.slice(1, 3));
      const mm = Number(d.slice(3, 5) || 0);
      if (hh > 23 || mm > 59) return null;
      off = (hh * 60 + mm) * (z[0] === '-' ? -1 : 1);
    }
    return {
      ms: wallToUtcMs(w) - off * 60000,
      how: off === 0 ? 'Date/time in UTC' : `Date/time at UTC${formatOffset(off)}`,
    };
  }
  const r = zonedToUtc(w, ZONE_ID[zone]);
  return {
    ms: r.ms,
    how: zone === 'utc' ? 'Date/time read as UTC' : 'Date/time read as Toronto time',
    dst: r.dst,
  };
}

// ---------- Durations ----------

const UNIT_MS: Record<string, number> = {
  w: 7 * 86400_000,
  d: 86400_000,
  h: 3600_000,
  m: 60_000,
  s: 1000,
  ms: 1,
};

const UNIT_ALIASES: Record<string, string> = {
  w: 'w',
  wk: 'w',
  wks: 'w',
  week: 'w',
  weeks: 'w',
  d: 'd',
  day: 'd',
  days: 'd',
  h: 'h',
  hr: 'h',
  hrs: 'h',
  hour: 'h',
  hours: 'h',
  m: 'm',
  min: 'm',
  mins: 'm',
  minute: 'm',
  minutes: 'm',
  s: 's',
  sec: 's',
  secs: 's',
  second: 's',
  seconds: 's',
  ms: 'ms',
};

/**
 * "+2h 30m", "-3d", "1d2h", "90 min", "-1w 2d". A leading sign applies to the whole thing;
 * each part may also carry its own sign. Days are exact 24-hour days.
 */
export function parseDuration(input: string): number | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  let sign = 1;
  if (s[0] === '+' || s[0] === '-') {
    sign = s[0] === '-' ? -1 : 1;
    s = s.slice(1).trim();
  }
  const re = /([+-]?)\s*(\d+(?:\.\d+)?)\s*([a-z]+)\s*,?\s*/gy;
  let total = 0;
  let count = 0;
  let m: RegExpExecArray | null;
  while (re.lastIndex < s.length && (m = re.exec(s))) {
    const unit = UNIT_ALIASES[m[3]!];
    if (!unit) return null;
    total += (m[1] === '-' ? -1 : 1) * Number(m[2]) * UNIT_MS[unit]!;
    count++;
  }
  if (!count || re.lastIndex !== s.length) return null;
  return Math.round(sign * total);
}

/** "2 d 3 h 4 min 5 s" (sign prefixed when negative). */
export function formatDuration(ms: number): string {
  if (ms === 0) return '0 s';
  const neg = ms < 0;
  let r = Math.abs(ms);
  const parts: string[] = [];
  for (const [u, label] of [
    ['d', 'd'],
    ['h', 'h'],
    ['m', 'min'],
    ['s', 's'],
  ] as const) {
    const n = Math.floor(r / UNIT_MS[u]!);
    if (n) parts.push(`${n} ${label}`);
    r -= n * UNIT_MS[u]!;
  }
  if (r) parts.push(`${r} ms`);
  return `${neg ? '−' : ''}${parts.join(' ')}`;
}
