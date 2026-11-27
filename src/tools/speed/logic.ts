/** Speed test helpers: test plans, result shaping, history stats and exports. Pure. */
import type { SpeedRun } from '../../lib/storage';

export const PROVIDER = 'Cloudflare Speed (speed.cloudflare.com)';
export const DEFAULT_SITE = 'Unlabelled';

/** A stored run, plus fields this tool adds (Dexie stores extra fields as-is). */
export interface Run extends SpeedRun {
  /** Latency while downloading (ms). */
  loadedDownMs?: number;
  /** Latency while uploading (ms). */
  loadedUpMs?: number;
  /** Approximate data used by the test (MB, decimal). */
  dataMB?: number;
  /** "quick" or "full". */
  plan?: Plan;
}

export type Plan = 'quick' | 'full';

export interface Step {
  type: 'latency' | 'download' | 'upload';
  numPackets?: number;
  bytes?: number;
  count?: number;
  bypassMinDuration?: boolean;
}

/** Cloudflare's default sequence (README of @cloudflare/speedtest). */
const FULL: Step[] = [
  { type: 'latency', numPackets: 1 },
  { type: 'download', bytes: 1e5, count: 1, bypassMinDuration: true },
  { type: 'latency', numPackets: 20 },
  { type: 'download', bytes: 1e5, count: 9 },
  { type: 'download', bytes: 1e6, count: 8 },
  { type: 'upload', bytes: 1e5, count: 8 },
  { type: 'upload', bytes: 1e6, count: 6 },
  { type: 'download', bytes: 1e7, count: 6 },
  { type: 'upload', bytes: 1e7, count: 4 },
  { type: 'download', bytes: 2.5e7, count: 4 },
  { type: 'upload', bytes: 2.5e7, count: 4 },
  { type: 'download', bytes: 1e8, count: 3 },
  { type: 'upload', bytes: 5e7, count: 3 },
  { type: 'download', bytes: 2.5e8, count: 2 },
];

/** Same ramp, capped at 10 MB requests: enough for links up to a few hundred Mbps. */
const QUICK: Step[] = FULL.filter((s) => s.type === 'latency' || (s.bytes ?? 0) <= 1e7);

export const plans: Record<Plan, Step[]> = { quick: QUICK, full: FULL };

/** Worst-case bytes a plan can move (the engine stops ramping early on slow links). */
export function maxPlanBytes(plan: Plan): number {
  return plans[plan].reduce((n, s) => n + (s.bytes ?? 0) * (s.count ?? 0), 0);
}

export const PHASE_LABEL: Record<string, string> = {
  latency: 'Measuring latency',
  download: 'Measuring download',
  upload: 'Measuring upload',
};

/** Rough progress 0–1 from the current step index. */
export function progress(stepIndex: number, total: number, finished: boolean): number {
  if (finished) return 1;
  if (total <= 0 || stepIndex < 0) return 0;
  return Math.min(0.99, stepIndex / total);
}

/** Subset of the engine's MeasurementSummary this tool uses. */
export interface Summary {
  download?: number;
  upload?: number;
  latency?: number;
  jitter?: number;
  downLoadedLatency?: number;
  upLoadedLatency?: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export const bpsToMbps = (bps: number) => round1(bps / 1e6);

/** Engine summary → the fields we store. */
export function runFromSummary(
  s: Summary,
  site: string,
  at: number,
  extra: { dataBytes?: number; plan?: Plan } = {},
): Run {
  const run: Run = { site: normaliseSite(site), at };
  if (s.download !== undefined) run.downMbps = bpsToMbps(s.download);
  if (s.upload !== undefined) run.upMbps = bpsToMbps(s.upload);
  if (s.latency !== undefined) run.latencyMs = round1(s.latency);
  if (s.jitter !== undefined && s.jitter !== null) run.jitterMs = round1(s.jitter);
  if (s.downLoadedLatency !== undefined) run.loadedDownMs = round1(s.downLoadedLatency);
  if (s.upLoadedLatency !== undefined) run.loadedUpMs = round1(s.upLoadedLatency);
  if (extra.dataBytes !== undefined) run.dataMB = round1(extra.dataBytes / 1e6);
  if (extra.plan) run.plan = extra.plan;
  return run;
}

export const hasResult = (r: Run) =>
  r.downMbps !== undefined || r.upMbps !== undefined || r.latencyMs !== undefined;

export function normaliseSite(s: string): string {
  const t = s.trim().replace(/\s+/g, ' ').slice(0, 60);
  return t || DEFAULT_SITE;
}

/** "245 Mbps", "8.4 Mbps", "—" */
export function fmtMbps(n: number | undefined): string {
  if (n === undefined || !Number.isFinite(n)) return '—';
  return `${n >= 100 ? Math.round(n) : round1(n)} Mbps`;
}

export function fmtMs(n: number | undefined): string {
  if (n === undefined || !Number.isFinite(n)) return '—';
  return `${n >= 100 ? Math.round(n) : round1(n)} ms`;
}

export function fmtWhen(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Pairs for a single run (ticket note / result rows). */
export function runPairs(r: Run): [string, string][] {
  const out: [string, string][] = [
    ['Download', fmtMbps(r.downMbps)],
    ['Upload', fmtMbps(r.upMbps)],
    ['Latency (idle)', fmtMs(r.latencyMs)],
    ['Jitter (idle)', fmtMs(r.jitterMs)],
  ];
  if (r.loadedDownMs !== undefined) out.push(['Latency while downloading', fmtMs(r.loadedDownMs)]);
  if (r.loadedUpMs !== undefined) out.push(['Latency while uploading', fmtMs(r.loadedUpMs)]);
  if (r.dataMB !== undefined) out.push(['Data used (approx.)', `${r.dataMB} MB`]);
  return out;
}

/** Distinct site labels, most recently used first. */
export function sitesByRecent(runs: Run[]): string[] {
  const last = new Map<string, number>();
  for (const r of runs) last.set(r.site, Math.max(last.get(r.site) ?? 0, r.at));
  return [...last.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
}

export function median(xs: number[]): number | undefined {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1]! + s[m]!) / 2;
}

export interface SiteStats {
  runs: number;
  downMedian?: number;
  upMedian?: number;
  latencyMedian?: number;
  first?: number;
  last?: number;
}

export function siteStats(runs: Run[]): SiteStats {
  const nums = (f: (r: Run) => number | undefined) =>
    runs.map(f).filter((n): n is number => n !== undefined);
  const ats = runs.map((r) => r.at);
  const dm = median(nums((r) => r.downMbps));
  const um = median(nums((r) => r.upMbps));
  const lm = median(nums((r) => r.latencyMs));
  return {
    runs: runs.length,
    downMedian: dm === undefined ? undefined : round1(dm),
    upMedian: um === undefined ? undefined : round1(um),
    latencyMedian: lm === undefined ? undefined : round1(lm),
    first: ats.length ? Math.min(...ats) : undefined,
    last: ats.length ? Math.max(...ats) : undefined,
  };
}

const csvCell = (v: string | number | undefined) => {
  if (v === undefined) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV with a header row; newest first. ISO timestamps so spreadsheets parse them. */
export function runsToCsv(runs: Run[]): string {
  const head = [
    'site',
    'time',
    'download_mbps',
    'upload_mbps',
    'latency_ms',
    'jitter_ms',
    'loaded_down_ms',
    'loaded_up_ms',
    'data_mb',
    'notes',
  ];
  const rows = [...runs]
    .sort((a, b) => b.at - a.at)
    .map((r) =>
      [
        r.site,
        new Date(r.at).toISOString(),
        r.downMbps,
        r.upMbps,
        r.latencyMs,
        r.jitterMs,
        r.loadedDownMs,
        r.loadedUpMs,
        r.dataMB,
        r.notes,
      ]
        .map(csvCell)
        .join(','),
    );
  return [head.join(','), ...rows].join('\n');
}

/** One line per run, for a ticket note. */
export function historyLines(runs: Run[]): string {
  return [...runs]
    .sort((a, b) => b.at - a.at)
    .map(
      (r) =>
        `${fmtWhen(r.at)}  down ${fmtMbps(r.downMbps)}, up ${fmtMbps(r.upMbps)}, latency ${fmtMs(r.latencyMs)}, jitter ${fmtMs(r.jitterMs)}`,
    )
    .join('\n');
}

/** Approximate bytes moved: downloads by measured transfer size (or payload), uploads by payload. */
export function dataBytes(
  down: { bytes: number; transferSize?: number }[],
  up: { bytes: number }[],
): number {
  const d = down.reduce(
    (n, p) => n + (p.transferSize && p.transferSize > 0 ? p.transferSize : p.bytes),
    0,
  );
  return d + up.reduce((n, p) => n + p.bytes, 0);
}

export const CAVEAT =
  "Measured to Cloudflare's nearest server over this device's current connection (Wi-Fi or cellular). It is not your ISP's own speed test and Wi-Fi signal, other users and the phone itself all affect it.";
