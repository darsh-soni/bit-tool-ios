/** Bytes and transfer time: unit conversions (SI 1000 vs IEC 1024) and copy-time estimates. */

export type Unit =
  'bit' | 'B' | 'KB' | 'MB' | 'GB' | 'TB' | 'PB' | 'KiB' | 'MiB' | 'GiB' | 'TiB' | 'PiB';

/** Bytes per unit. KB etc. are decimal (SI, what drive makers use); KiB etc. are binary. */
export const UNIT_BYTES: Record<Unit, number> = {
  bit: 1 / 8,
  B: 1,
  KB: 1e3,
  MB: 1e6,
  GB: 1e9,
  TB: 1e12,
  PB: 1e15,
  KiB: 2 ** 10,
  MiB: 2 ** 20,
  GiB: 2 ** 30,
  TiB: 2 ** 40,
  PiB: 2 ** 50,
};

export const DECIMAL_UNITS: Unit[] = ['KB', 'MB', 'GB', 'TB', 'PB'];
export const BINARY_UNITS: Unit[] = ['KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
export const ALL_UNITS: Unit[] = ['bit', 'B', ...DECIMAL_UNITS, ...BINARY_UNITS];

export const isUnit = (s: string): s is Unit => (ALL_UNITS as string[]).includes(s);

/** Case-insensitive unit lookup that keeps the KB/KiB distinction ("gib" → GiB, "gb" → GB). */
export function parseUnit(s: string): Unit | null {
  const t = s.trim();
  if (isUnit(t)) return t;
  const l = t.toLowerCase();
  if (l === 'b' || l === 'byte' || l === 'bytes') return 'B';
  if (l === 'bit' || l === 'bits') return 'bit';
  return ALL_UNITS.find((u) => u.toLowerCase() === l) ?? null;
}

/** Parse "50", "1,000.5", "1.5e3". Negative and non-finite are rejected. */
export function parseNumber(s: string): number | null {
  const t = s.trim().replace(/[,\s_]/g, '');
  if (!/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export const toBytes = (value: number, unit: Unit): number => value * UNIT_BYTES[unit];
export const fromBytes = (bytes: number, unit: Unit): number => bytes / UNIT_BYTES[unit];

/** Human number: grouping, up to 3 decimals (more significant digits for tiny values). */
export function fmt(n: number): string {
  if (n === 0) return '0';
  if (!Number.isFinite(n)) return '∞';
  if (n >= 1e21) return n.toExponential(4);
  if (n < 0.001) return n.toPrecision(4);
  return n.toLocaleString('en-CA', { maximumFractionDigits: n < 1 ? 6 : 3 });
}

/** The value in every unit, smallest first. */
export function allUnits(bytes: number): [Unit, string][] {
  return ALL_UNITS.map((u) => [u, fmt(fromBytes(bytes, u))]);
}

/** Pick the largest unit (of one family) where the value is ≥ 1. */
export function bestUnit(bytes: number, binary: boolean): Unit {
  const list = binary ? BINARY_UNITS : DECIMAL_UNITS;
  let best: Unit = 'B';
  for (const u of list) if (bytes >= UNIT_BYTES[u]) best = u;
  return best;
}

export const pretty = (bytes: number, binary: boolean): string => {
  const u = bestUnit(bytes, binary);
  return `${fmt(Math.round(fromBytes(bytes, u) * 100) / 100)} ${u}`;
};

// ---------- Transfer time ----------

export type SpeedUnit = 'Kbps' | 'Mbps' | 'Gbps';
export const SPEED_BPS: Record<SpeedUnit, number> = { Kbps: 1e3, Mbps: 1e6, Gbps: 1e9 };

/** Seconds to move `bytes` over a link of `speed` at `efficiency` (0–1]. */
export function transferSeconds(
  bytes: number,
  speed: number,
  unit: SpeedUnit,
  efficiency: number,
): number | null {
  const bps = speed * SPEED_BPS[unit] * efficiency;
  if (!(bps > 0) || !(efficiency > 0) || efficiency > 1) return null;
  return (bytes * 8) / bps;
}

/** "2 h 15 min 4 s", "1 d 3 h 0 min 0 s", "0.4 s". */
export function formatHms(seconds: number): string {
  if (seconds < 1) return `${Math.round(seconds * 10) / 10 || '< 0.1'} s`;
  const s = Math.round(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts: string[] = [];
  if (d) parts.push(`${d} d`);
  if (d || h) parts.push(`${h} h`);
  if (d || h || m) parts.push(`${m} min`);
  parts.push(`${sec} s`);
  return parts.join(' ');
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Plain English: "about 2 h 15 min", "about 40 seconds", "about 3 days 4 h". */
export function aboutText(seconds: number): string {
  if (seconds < 1) return 'under a second';
  if (seconds < 60) return `about ${plural(Math.round(seconds), 'second')}`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `about ${mins} min`;
  if (seconds < 86400) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `about ${h} h ${m} min` : `about ${h} h`;
  }
  const hours = Math.round(seconds / 3600);
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  return h ? `about ${plural(d, 'day')} ${h} h` : `about ${plural(d, 'day')}`;
}

/** Effective throughput in MB/s (decimal), what copy dialogs usually show. */
export function throughputMBps(speed: number, unit: SpeedUnit, efficiency: number): number {
  return (speed * SPEED_BPS[unit] * efficiency) / 8 / 1e6;
}

/** "A 1 TB drive holds 1,000,000,000,000 bytes, which Windows shows as 931.32 GB (really GiB)." */
export function driveExplain(value: number, unit: Unit): { bytes: number; shown: string } {
  const bytes = toBytes(value, unit);
  const u = bestUnit(bytes, true);
  return { bytes, shown: `${fmt(Math.round(fromBytes(bytes, u) * 100) / 100)} ${u}` };
}
