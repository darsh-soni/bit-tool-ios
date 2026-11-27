import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SITE,
  bpsToMbps,
  dataBytes,
  fmtMbps,
  fmtMs,
  hasResult,
  historyLines,
  maxPlanBytes,
  median,
  normaliseSite,
  plans,
  progress,
  runFromSummary,
  runPairs,
  runsToCsv,
  siteStats,
  sitesByRecent,
  type Run,
} from './logic';

const AT = Date.UTC(2026, 10, 27, 15, 30);

describe('plans', () => {
  it('full plan matches the library default and quick caps at 10 MB', () => {
    expect(plans.full).toHaveLength(14);
    expect(plans.quick.every((s) => (s.bytes ?? 0) <= 1e7)).toBe(true);
    expect(plans.quick.some((s) => s.type === 'upload')).toBe(true);
    expect(plans.quick.filter((s) => s.type === 'latency')).toHaveLength(2);
  });
  it('max data per plan', () => {
    expect(maxPlanBytes('quick')).toBe(1e5 * 10 + 1e6 * 8 + 1e5 * 8 + 1e6 * 6 + 1e7 * 6 + 1e7 * 4);
    expect(maxPlanBytes('full')).toBeGreaterThan(1e9);
  });
});

describe('dataBytes', () => {
  it('prefers transfer size for downloads, payload for uploads', () => {
    expect(
      dataBytes(
        [
          { bytes: 100, transferSize: 120 },
          { bytes: 50, transferSize: 0 },
        ],
        [{ bytes: 30 }],
      ),
    ).toBe(200);
    expect(dataBytes([], [])).toBe(0);
  });
});

describe('progress', () => {
  it('is bounded', () => {
    expect(progress(-1, 10, false)).toBe(0);
    expect(progress(0, 0, false)).toBe(0);
    expect(progress(5, 10, false)).toBe(0.5);
    expect(progress(10, 10, false)).toBe(0.99);
    expect(progress(3, 10, true)).toBe(1);
  });
});

describe('runFromSummary', () => {
  it('converts bps to Mbps and rounds', () => {
    const r = runFromSummary(
      {
        download: 245_678_000,
        upload: 21_040_000,
        latency: 12.345,
        jitter: 1.26,
        downLoadedLatency: 40.04,
        upLoadedLatency: 88.88,
      },
      '  Main   office ',
      AT,
      { dataBytes: 123_456_789, plan: 'quick' },
    );
    expect(r).toEqual({
      site: 'Main office',
      at: AT,
      downMbps: 245.7,
      upMbps: 21,
      latencyMs: 12.3,
      jitterMs: 1.3,
      loadedDownMs: 40,
      loadedUpMs: 88.9,
      dataMB: 123.5,
      plan: 'quick',
    });
    expect(hasResult(r)).toBe(true);
  });
  it('omits missing values and labels blank sites', () => {
    const r = runFromSummary({}, '   ', AT);
    expect(r).toEqual({ site: DEFAULT_SITE, at: AT });
    expect(hasResult(r)).toBe(false);
  });
  it('bpsToMbps', () => {
    expect(bpsToMbps(1e6)).toBe(1);
    expect(bpsToMbps(950_049_999)).toBe(950);
  });
});

describe('formatting', () => {
  it('Mbps and ms', () => {
    expect(fmtMbps(undefined)).toBe('—');
    expect(fmtMbps(8.44)).toBe('8.4 Mbps');
    expect(fmtMbps(245.7)).toBe('246 Mbps');
    expect(fmtMs(12.34)).toBe('12.3 ms');
    expect(fmtMs(150.4)).toBe('150 ms');
    expect(fmtMs(NaN)).toBe('—');
  });
  it('normaliseSite trims and caps length', () => {
    expect(normaliseSite('a'.repeat(80))).toHaveLength(60);
    expect(normaliseSite('')).toBe(DEFAULT_SITE);
  });
  it('runPairs includes loaded latency only when measured', () => {
    expect(runPairs({ site: 'x', at: AT, downMbps: 10 }).map((p) => p[0])).toEqual([
      'Download',
      'Upload',
      'Latency (idle)',
      'Jitter (idle)',
    ]);
    expect(
      runPairs({ site: 'x', at: AT, loadedDownMs: 30, loadedUpMs: 50, dataMB: 12 }).length,
    ).toBe(7);
  });
});

const RUNS: Run[] = [
  { site: 'Main office', at: AT, downMbps: 100, upMbps: 20, latencyMs: 10 },
  {
    site: 'Warehouse',
    at: AT + 1000,
    downMbps: 50,
    upMbps: 5,
    latencyMs: 30,
    notes: 'by "dock", AP 2',
  },
  { site: 'Main office', at: AT + 2000, downMbps: 200, upMbps: 40, latencyMs: 12 },
  { site: 'Main office', at: AT - 5000, downMbps: 150 },
];

describe('history', () => {
  it('sitesByRecent', () => {
    expect(sitesByRecent(RUNS)).toEqual(['Main office', 'Warehouse']);
    expect(sitesByRecent([])).toEqual([]);
  });
  it('median', () => {
    expect(median([])).toBeUndefined();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
  it('siteStats', () => {
    const s = siteStats(RUNS.filter((r) => r.site === 'Main office'));
    expect(s).toEqual({
      runs: 3,
      downMedian: 150,
      upMedian: 30,
      latencyMedian: 11,
      first: AT - 5000,
      last: AT + 2000,
    });
    expect(siteStats([]).runs).toBe(0);
  });
  it('CSV is newest first, quoted where needed', () => {
    const csv = runsToCsv(RUNS).split('\n');
    expect(csv[0]).toBe(
      'site,time,download_mbps,upload_mbps,latency_ms,jitter_ms,loaded_down_ms,loaded_up_ms,data_mb,notes',
    );
    expect(csv).toHaveLength(5);
    expect(csv[1]).toBe('Main office,2026-11-27T15:30:02.000Z,200,40,12,,,,,');
    expect(csv[2]).toBe('Warehouse,2026-11-27T15:30:01.000Z,50,5,30,,,,,"by ""dock"", AP 2"');
    expect(csv[4]).toBe('Main office,2026-11-27T15:29:55.000Z,150,,,,,,,');
  });
  it('historyLines', () => {
    const lines = historyLines(RUNS.slice(0, 1)).split('\n');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/down 100 Mbps, up 20 Mbps, latency 10 ms, jitter —$/);
  });
});
