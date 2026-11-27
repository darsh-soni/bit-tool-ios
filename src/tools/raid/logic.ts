/** RAID capacity, fault tolerance and rough performance. Pure. All disks assumed identical. */

export type Level = 'jbod' | '0' | '1' | '5' | '6' | '10' | '50' | '60';

export const LEVELS: { value: Level; label: string }[] = [
  { value: '0', label: 'RAID 0' },
  { value: '1', label: 'RAID 1' },
  { value: '5', label: 'RAID 5' },
  { value: '6', label: 'RAID 6' },
  { value: '10', label: 'RAID 10' },
  { value: '50', label: 'RAID 50' },
  { value: '60', label: 'RAID 60' },
  { value: 'jbod', label: 'JBOD' },
];

export const levelName = (l: Level) => LEVELS.find((x) => x.value === l)!.label;

export const usesGroups = (l: Level) => l === '50' || l === '60';

export interface Input {
  level: Level;
  disks: number;
  /** Size of one disk in TB (decimal, as printed on the label). */
  sizeTB: number;
  /** RAID 50/60 only: number of RAID 5/6 groups striped together. */
  groups?: number;
}

export interface Result {
  level: Level;
  disks: number;
  rawTB: number;
  usableTB: number;
  usableTiB: number;
  /** 0–100. */
  efficiency: number;
  /** Disk failures always survived. */
  tolerates: number;
  /** Best case (failures in the right places). */
  toleratesBest: number;
  faultText: string;
  /** Approximate multiples of one disk. */
  read: number;
  write: number;
  /** Random-write penalty (back-end I/Os per front-end write). */
  writePenalty: number;
  perfText: string;
  warnings: string[];
}

export type Validation = { ok: true } | { ok: false; error: string };

export const TB_TO_TIB = 1e12 / 2 ** 40;

export function minDisks(level: Level, groups = 2): number {
  switch (level) {
    case 'jbod':
      return 1;
    case '0':
    case '1':
      return 2;
    case '5':
      return 3;
    case '6':
    case '10':
      return 4;
    case '50':
      return 3 * Math.max(2, groups);
    case '60':
      return 4 * Math.max(2, groups);
  }
}

export function validate(i: Input): Validation {
  const g = i.groups ?? 2;
  if (!Number.isInteger(i.disks) || i.disks < 1)
    return { ok: false, error: 'Enter how many disks.' };
  if (!(i.sizeTB > 0) || !Number.isFinite(i.sizeTB))
    return { ok: false, error: 'Enter the size of one disk in TB.' };
  if (usesGroups(i.level) && (!Number.isInteger(g) || g < 2))
    return { ok: false, error: `${levelName(i.level)} needs at least 2 groups.` };
  const min = minDisks(i.level, g);
  if (i.disks < min)
    return {
      ok: false,
      error: usesGroups(i.level)
        ? `${levelName(i.level)} with ${g} groups needs at least ${min} disks (${min / g} per group).`
        : `${levelName(i.level)} needs at least ${min} disks.`,
    };
  if (i.level === '10' && i.disks % 2)
    return { ok: false, error: 'RAID 10 needs an even number of disks (mirrored pairs).' };
  if (usesGroups(i.level) && i.disks % g)
    return {
      ok: false,
      error: `${i.disks} disks don't split evenly into ${g} groups. Use a multiple of ${g}.`,
    };
  return { ok: true };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function calc(i: Input): Result | null {
  if (!validate(i).ok) return null;
  const n = i.disks;
  const s = i.sizeTB;
  const g = usesGroups(i.level) ? (i.groups ?? 2) : 1;
  const per = n / g;
  let dataDisks: number;
  let tol: number;
  let best: number;
  let read: number;
  let write: number;
  let penalty: number;
  let faultText: string;
  switch (i.level) {
    case 'jbod':
      dataDisks = n;
      tol = best = 0;
      read = write = 1;
      penalty = 1;
      faultText =
        'No redundancy. A failed disk loses its data, and usually the whole spanned volume.';
      break;
    case '0':
      dataDisks = n;
      tol = best = 0;
      read = write = n;
      penalty = 1;
      faultText = 'No redundancy. Any disk failure loses everything.';
      break;
    case '1':
      dataDisks = 1;
      tol = best = n - 1;
      read = n;
      write = 1;
      penalty = n;
      faultText =
        n === 2
          ? 'Survives 1 disk failure (mirror).'
          : `Survives ${n - 1} disk failures (${n}-way mirror; many controllers only do 2-way).`;
      break;
    case '5':
      dataDisks = n - 1;
      tol = best = 1;
      read = n - 1;
      write = n / 4;
      penalty = 4;
      faultText =
        'Survives 1 disk failure. A second failure before the rebuild finishes loses everything.';
      break;
    case '6':
      dataDisks = n - 2;
      tol = best = 2;
      read = n - 2;
      write = n / 6;
      penalty = 6;
      faultText = 'Survives any 2 disk failures.';
      break;
    case '10':
      dataDisks = n / 2;
      tol = 1;
      best = n / 2;
      read = n;
      write = n / 2;
      penalty = 2;
      faultText = `Always survives 1 disk failure; up to ${n / 2} if each is in a different mirrored pair. Losing both disks of one pair loses everything.`;
      break;
    case '50':
      dataDisks = g * (per - 1);
      tol = 1;
      best = g;
      read = n - g;
      write = n / 4;
      penalty = 4;
      faultText = `Always survives 1 disk failure; up to ${g} if each is in a different RAID 5 group (${plural(per, 'disk')} each). Two failures in one group lose everything.`;
      break;
    case '60':
      dataDisks = g * (per - 2);
      tol = 2;
      best = 2 * g;
      read = n - 2 * g;
      write = n / 6;
      penalty = 6;
      faultText = `Always survives any 2 disk failures; up to ${2 * g} if no group (${plural(per, 'disk')} each) loses more than 2.`;
      break;
  }
  const rawTB = n * s;
  const usableTB = dataDisks * s;
  const warnings: string[] = [];
  if (i.level === '5' && s >= 8)
    warnings.push(
      'RAID 5 with large disks: rebuilds take a long time and a second failure or read error during the rebuild loses the array. Consider RAID 6 or RAID 10.',
    );
  if (i.level === '0')
    warnings.push('RAID 0 is for scratch or cache data only. Keep a backup of anything on it.');
  if ((i.level === '5' || i.level === '6') && n > 16)
    warnings.push('Very wide parity arrays rebuild slowly. Consider RAID 50/60 or several arrays.');
  if (i.level === '1' && n > 3)
    warnings.push(
      'Check your controller supports more than a 2-way mirror; otherwise use RAID 10.',
    );
  const perfText =
    `Reads about ${fmtX(read)} one disk; random writes about ${fmtX(write)}` +
    (penalty > 1 ? ` (write penalty ${penalty})` : '') +
    '. Rough guide only: controller cache, SSD vs HDD and workload change this a lot.';
  return {
    level: i.level,
    disks: n,
    rawTB: r2(rawTB),
    usableTB: r2(usableTB),
    usableTiB: r2(usableTB * TB_TO_TIB),
    efficiency: Math.round((usableTB / rawTB) * 1000) / 10,
    tolerates: tol,
    toleratesBest: best,
    faultText,
    read: r2(read),
    write: r2(write),
    writePenalty: penalty,
    perfText,
    warnings,
  };
}

export function fmtX(x: number): string {
  return `${Math.round(x * 10) / 10}×`;
}

/** "12 TB" / "1.5 TB" / "960 GB" for small values. */
export function fmtTB(tb: number): string {
  if (tb < 1) return `${Math.round(tb * 1000)} GB`;
  return `${Math.round(tb * 100) / 100} TB`;
}

export function fmtTiB(tib: number): string {
  if (tib < 1) return `${Math.round(tib * 1024)} GiB`;
  return `${Math.round(tib * 100) / 100} TiB`;
}

/** Parse "4", "1.92", "960GB", "4 TB", "3.84T" to TB. */
export function parseSize(s: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(t|tb|g|gb)?\s*$/i.exec(s);
  if (!m) return null;
  const n = Number(m[1]!.replace(',', '.'));
  const unit = (m[2] ?? 'tb').toLowerCase();
  return unit.startsWith('g') ? n / 1000 : n;
}
