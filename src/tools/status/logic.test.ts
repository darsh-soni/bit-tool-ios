import { describe, expect, it } from 'vitest';
import type { StatusVendor } from '../../lib/storage';
import {
  DEFAULT_VENDORS,
  ago,
  boardCounts,
  boardDoc,
  boardLine,
  cleanVendor,
  firstLine,
  humanise,
  indicatorLabel,
  indicatorStatus,
  moveItem,
  normaliseBase,
  normaliseLink,
  parseSummary,
  summaryUrl,
  validateVendor,
  type VendorResult,
} from './logic';

/** Trimmed real-shaped Statuspage summary.json (example.com data). */
const FIXTURE = {
  page: {
    id: 'x',
    name: 'Example',
    url: 'https://status.example.com',
    updated_at: '2026-11-27T10:00:00.000Z',
  },
  status: { indicator: 'minor', description: 'Partially Degraded Service' },
  components: [
    { name: 'API', status: 'operational', group: false },
    { name: 'Dashboard', status: 'degraded_performance', group: false },
    { name: 'Region group', status: 'partial_outage', group: true },
    { name: 'Email', status: 'partial_outage', group: false, group_id: 'g' },
  ],
  incidents: [
    {
      name: 'Delayed email delivery',
      status: 'identified',
      impact: 'minor',
      shortlink: 'https://stspg.io/abc',
      incident_updates: [
        {
          status: 'investigating',
          body: 'We are investigating.',
          created_at: '2026-11-27T09:00:00Z',
        },
        {
          status: 'identified',
          body: 'Cause found.\nFix rolling out.',
          created_at: '2026-11-27T09:30:00Z',
          display_at: '2026-11-27T09:30:00Z',
        },
      ],
    },
    { name: 'Old', status: 'resolved', impact: 'major', incident_updates: [] },
  ],
  scheduled_maintenances: [
    {
      name: 'Database upgrade',
      status: 'scheduled',
      impact: 'maintenance',
      scheduled_for: '2026-11-28T02:00:00Z',
      scheduled_until: '2026-11-28T04:00:00Z',
      shortlink: 'https://stspg.io/m1',
    },
    { name: 'Done', status: 'completed', scheduled_for: '2026-11-01T00:00:00Z' },
  ],
};

describe('default vendors', () => {
  it('has https URLs, Cloudflare as Statuspage and Microsoft 365 as a link', () => {
    for (const v of DEFAULT_VENDORS) expect(v.url.startsWith('https://')).toBe(true);
    expect(DEFAULT_VENDORS.find((v) => v.name === 'Cloudflare')).toEqual({
      name: 'Cloudflare',
      url: 'https://www.cloudflarestatus.com',
      kind: 'statuspage',
    });
    expect(DEFAULT_VENDORS.find((v) => v.name === 'Microsoft 365')).toEqual({
      name: 'Microsoft 365',
      url: 'https://status.cloud.microsoft',
      kind: 'link',
    });
    expect(new Set(DEFAULT_VENDORS.map((v) => v.name)).size).toBe(DEFAULT_VENDORS.length);
  });
});

describe('parseSummary', () => {
  const s = parseSummary(FIXTURE);
  it('reads the overall status', () => {
    expect(s.indicator).toBe('minor');
    expect(s.description).toBe('Partially Degraded Service');
    expect(s.pageUpdated).toBe(Date.parse('2026-11-27T10:00:00.000Z'));
  });
  it('keeps unresolved incidents with the latest update', () => {
    expect(s.incidents).toEqual([
      {
        name: 'Delayed email delivery',
        status: 'identified',
        impact: 'minor',
        url: 'https://stspg.io/abc',
        latest: {
          status: 'identified',
          body: 'Cause found.\nFix rolling out.',
          at: Date.parse('2026-11-27T09:30:00Z'),
        },
      },
    ]);
  });
  it('keeps upcoming maintenance, drops completed', () => {
    expect(s.maintenance).toEqual([
      {
        name: 'Database upgrade',
        status: 'scheduled',
        from: Date.parse('2026-11-28T02:00:00Z'),
        until: Date.parse('2026-11-28T04:00:00Z'),
        url: 'https://stspg.io/m1',
      },
    ]);
  });
  it('lists non-operational components, not groups', () => {
    expect(s.degraded).toEqual([
      { name: 'Dashboard', status: 'degraded_performance' },
      { name: 'Email', status: 'partial_outage' },
    ]);
  });
  it('handles a minimal all-clear summary', () => {
    expect(parseSummary({ status: { indicator: 'none', description: '' } })).toEqual({
      indicator: 'none',
      description: 'Operational',
      incidents: [],
      maintenance: [],
      degraded: [],
    });
  });
  it('treats unknown indicators as minor', () => {
    expect(parseSummary({ status: { indicator: 'weird' } }).indicator).toBe('minor');
  });
  it('rejects non-Statuspage JSON', () => {
    expect(() => parseSummary({ hello: 1 })).toThrow(/Statuspage/);
    expect(() => parseSummary(null)).toThrow();
    expect(() => parseSummary('x')).toThrow();
  });
});

describe('indicator mapping', () => {
  it('maps none/minor/major/critical to OK/Warn/Fail', () => {
    expect(indicatorStatus('none')).toBe('ok');
    expect(indicatorStatus('minor')).toBe('warn');
    expect(indicatorStatus('major')).toBe('fail');
    expect(indicatorStatus('critical')).toBe('fail');
    expect(indicatorStatus('maintenance')).toBe('info');
    expect(indicatorLabel('critical')).toBe('Critical outage');
  });
  it('humanises statuses', () => {
    expect(humanise('partial_outage')).toBe('Partial outage');
    expect(humanise('')).toBe('');
  });
});

describe('URLs', () => {
  it('normalises Statuspage bases to the https origin', () => {
    expect(normaliseBase('status.example.com/')).toEqual({
      ok: true,
      url: 'https://status.example.com',
    });
    expect(normaliseBase('https://status.example.com/api/v2/summary.json')).toEqual({
      ok: true,
      url: 'https://status.example.com',
    });
    expect(normaliseBase('http://status.example.com').ok).toBe(false);
    expect(normaliseBase('').ok).toBe(false);
    expect(normaliseBase('javascript:alert(1)').ok).toBe(false);
  });
  it('keeps paths for links', () => {
    expect(normaliseLink('https://example.com/status?x=1')).toEqual({
      ok: true,
      url: 'https://example.com/status?x=1',
    });
    expect(normaliseLink('example.com')).toEqual({ ok: true, url: 'https://example.com' });
  });
  it('builds the summary URL', () => {
    expect(summaryUrl('https://www.cloudflarestatus.com')).toBe(
      'https://www.cloudflarestatus.com/api/v2/summary.json',
    );
    expect(summaryUrl('https://status.example.com/')).toBe(
      'https://status.example.com/api/v2/summary.json',
    );
  });
  it('validates and cleans drafts', () => {
    expect(validateVendor({ name: '', url: 'x', kind: 'link' }).name).toBeDefined();
    expect(validateVendor({ name: 'A', url: 'http://a.example', kind: 'statuspage' }).url).toMatch(
      /https/,
    );
    expect(cleanVendor({ name: ' A ', url: 'status.example.com/', kind: 'statuspage' })).toEqual({
      name: 'A',
      url: 'https://status.example.com',
      kind: 'statuspage',
    });
  });
  it('moves vendors', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });
});

describe('board', () => {
  const vendors: StatusVendor[] = [
    { id: 1, name: 'Example', url: 'https://status.example.com', kind: 'statuspage', order: 0 },
    { id: 2, name: 'Broken', url: 'https://status.example.net', kind: 'statuspage', order: 1 },
    { id: 3, name: 'M365', url: 'https://status.cloud.microsoft', kind: 'link', order: 2 },
  ];
  const results = new Map<number, VendorResult>([
    [1, { state: 'ok', summary: parseSummary(FIXTURE), ms: 120, at: 0 }],
    [2, { state: 'error', message: 'blocked by CORS', at: 0 }],
  ]);
  it('counts states', () => {
    expect(boardCounts([...results.values(), undefined])).toEqual({ ok: 0, issues: 1, errors: 1 });
  });
  it('formats lines with incidents and maintenance', () => {
    expect(boardLine(vendors[0]!, results.get(1))).toBe(
      [
        'Example: Minor issue, Partially Degraded Service',
        '  - Delayed email delivery (Identified): Cause found.',
        '  - Maintenance: Database upgrade (Scheduled)',
      ].join('\n'),
    );
    expect(boardLine(vendors[1]!, results.get(2))).toBe("Broken: couldn't check (blocked by CORS)");
    expect(boardLine(vendors[2]!)).toBe('M365: check https://status.cloud.microsoft');
    expect(boardLine(vendors[0]!)).toBe('Example: not checked');
  });
  it('builds an export doc', () => {
    const d = boardDoc(vendors, results, 0);
    expect(d.title).toBe('Vendor status');
    expect((d.results as string).split('\n')).toHaveLength(5);
  });
  it('shortens long first lines', () => {
    expect(firstLine('a'.repeat(200), 10)).toBe('aaaaaaaaa…');
  });
});

describe('ago', () => {
  const now = Date.parse('2026-11-27T12:00:00Z');
  it('formats relative times', () => {
    expect(ago(now - 10_000, now)).toBe('just now');
    expect(ago(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(ago(now - 3 * 3_600_000, now)).toBe('3 h ago');
    expect(ago(now - 3 * 86_400_000, now)).toMatch(/2026/);
  });
});
