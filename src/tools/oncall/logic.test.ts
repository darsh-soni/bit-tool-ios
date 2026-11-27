import { describe, expect, it } from 'vitest';
import type { Incident } from '../../lib/storage';
import { formatITGlueNote, formatTicketNote } from '../../lib/export';
import {
  addEntry,
  closeIncident,
  durationMs,
  formatDuration,
  formatStamp,
  formatTime,
  handover,
  handoverDoc,
  handoverText,
  incidentDoc,
  isOpen,
  latestEntry,
  newIncident,
  reopenIncident,
  severityMeta,
  sortIncidents,
} from './logic';

/** Local time, so the tests hold in any timezone. */
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime();
const MIN = 60_000;

const inc = (p: Partial<Incident> & Pick<Incident, 'id' | 'title'>): Incident => ({
  severity: 'medium',
  opened: at(27, 8),
  entries: [],
  ...p,
});

describe('create and edit', () => {
  it('creates with trimmed fields and an optional first entry', () => {
    expect(
      newIncident({ title: ' VPN down ', severity: 'high', client: ' ', firstEntry: ' Paged ' }, 5),
    ).toEqual({
      title: 'VPN down',
      severity: 'high',
      opened: 5,
      entries: [{ at: 5, text: 'Paged' }],
    });
    expect(newIncident({ title: '', severity: 'low', client: 'Example Co' }, 1)).toEqual({
      title: 'Incident',
      severity: 'low',
      client: 'Example Co',
      opened: 1,
      entries: [],
    });
  });
  it('adds entries in time order and ignores empty text', () => {
    const a = inc({ id: 1, title: 'x' });
    const b = addEntry(addEntry(a, 'second', 20), 'first', 10);
    expect(b.entries.map((e) => e.text)).toEqual(['first', 'second']);
    expect(addEntry(a, '   ', 1)).toBe(a);
    expect(latestEntry(b)?.text).toBe('second');
    expect(latestEntry(a)).toBeUndefined();
  });
  it('closes and reopens with timeline entries', () => {
    const a = inc({ id: 1, title: 'x' });
    const c = closeIncident(a, at(27, 9), 'Rebooted firewall');
    expect(c.closed).toBe(at(27, 9));
    expect(c.entries).toEqual([{ at: at(27, 9), text: 'Closed: Rebooted firewall' }]);
    expect(closeIncident(c, at(27, 10))).toBe(c);
    const r = reopenIncident(c, at(27, 11));
    expect(isOpen(r)).toBe(true);
    expect('closed' in r).toBe(false);
    expect(latestEntry(r)).toEqual({ at: at(27, 11), text: 'Reopened' });
    expect(reopenIncident(r, 1)).toBe(r);
    expect(closeIncident(a, 7).entries).toEqual([]);
  });
});

describe('durations and times', () => {
  it('measures open and closed incidents', () => {
    expect(durationMs({ opened: at(27, 8) }, at(27, 9, 5))).toBe(65 * MIN);
    expect(durationMs({ opened: at(27, 8), closed: at(27, 8, 30) }, at(28, 0))).toBe(30 * MIN);
    expect(durationMs({ opened: 10 }, 5)).toBe(0);
  });
  it('formats durations', () => {
    expect(formatDuration(30_000)).toBe('< 1 min');
    expect(formatDuration(45 * MIN)).toBe('45 min');
    expect(formatDuration(125 * MIN)).toBe('2 h 05 min');
    expect(formatDuration((3 * 1440 + 4 * 60 + 10) * MIN)).toBe('3 d 4 h');
    expect(formatDuration(1440 * MIN)).toBe('1 d');
  });
  it('formats local times', () => {
    expect(formatStamp(at(27, 9, 5))).toBe('2026-11-27 09:05');
    expect(formatTime(at(27, 9, 5), at(27, 23))).toBe('09:05');
    expect(formatTime(at(26, 22, 0), at(27, 1))).toBe('2026-11-26 22:00');
  });
});

describe('sortIncidents', () => {
  it('puts open first by severity then newest, then closed newest first', () => {
    const list = [
      inc({ id: 1, title: 'closed old', closed: at(27, 9) }),
      inc({ id: 2, title: 'open low', severity: 'low', opened: at(27, 12) }),
      inc({ id: 3, title: 'open crit', severity: 'critical', opened: at(27, 7) }),
      inc({ id: 4, title: 'closed new', closed: at(27, 11) }),
      inc({ id: 5, title: 'open low newer', severity: 'low', opened: at(27, 13) }),
    ];
    expect(sortIncidents(list).map((i) => i.id)).toEqual([3, 5, 2, 4, 1]);
  });
});

describe('handover', () => {
  const from = at(26, 18);
  const to = at(27, 18);
  const list: Incident[] = [
    inc({
      id: 1,
      title: 'Email delays',
      severity: 'high',
      client: 'Example Co',
      opened: at(27, 9),
      entries: [
        { at: at(27, 9), text: 'Reported by user' },
        { at: at(27, 10, 30), text: 'Waiting on vendor' },
        { at: at(27, 19), text: 'after the range' },
      ],
    }),
    inc({
      id: 2,
      title: 'Printer offline',
      severity: 'low',
      opened: at(27, 8),
      closed: at(27, 9, 15),
    }),
    inc({ id: 3, title: 'Closed last week', opened: at(20, 8), closed: at(20, 9) }),
    inc({ id: 4, title: 'Opened after range', opened: at(27, 19) }),
    inc({ id: 5, title: 'Closed after range', opened: at(27, 10), closed: at(27, 20) }),
  ];
  const h = handover(list, from, to);
  it('selects open and closed incidents for the range', () => {
    expect(h.open.map((i) => i.id)).toEqual([1, 5]);
    expect(h.closed.map((i) => i.id)).toEqual([2]);
  });
  it('writes copyable text with latest entry and duration', () => {
    expect(handoverText(h)).toBe(
      [
        'Handover 2026-11-26 18:00 to 2026-11-27 18:00',
        '',
        'Open (2)',
        '  - [High] Email delays (Example Co), open 9 h 00 min',
        '    Latest: 2026-11-27 10:30 Waiting on vendor',
        '  - [Medium] Closed after range, open 8 h 00 min',
        '    Latest: no entries yet',
        '',
        'Closed (1)',
        '  - [Low] Printer offline, closed 2026-11-27 09:15 after 1 h 15 min',
      ].join('\n'),
    );
  });
  it('says None when empty', () => {
    const t = handoverText(handover([], from, to));
    expect(t).toContain('Open (0)\n  None');
    expect(t).toContain('Closed (0)\n  None');
    expect(handoverDoc(handover([], from, to)).title).toBe('On-call handover');
  });
});

describe('incidentDoc', () => {
  it('exports a timeline with severity, client and duration', () => {
    const i = closeIncident(
      inc({
        id: 9,
        title: 'Site offline',
        severity: 'critical',
        client: 'Example Co',
        opened: at(27, 8),
        entries: [{ at: at(27, 8), text: 'ISP outage confirmed' }],
      }),
      at(27, 10, 20),
      'ISP restored',
    );
    const d = incidentDoc(i, at(27, 12));
    expect(d.title).toBe('Incident: Site offline');
    expect(d.inputs?.[0]).toEqual(['Severity', 'Critical']);
    expect(d.inputs?.at(-1)).toEqual(['Duration', '2 h 20 min']);
    expect(d.results).toBe(
      '2026-11-27 08:00  ISP outage confirmed\n2026-11-27 10:20  Closed: ISP restored',
    );
    expect(formatTicketNote(d)).toContain('Client: Example Co');
    expect(formatITGlueNote(d)).toContain('Incident: Site offline');
  });
  it('labels an open incident and empty timeline', () => {
    const d = incidentDoc(inc({ id: 1, title: 'x', opened: at(27, 8) }), at(27, 8, 45));
    expect(d.inputs?.at(-1)).toEqual(['Open for', '45 min']);
    expect(d.results).toBe('(no entries)');
    expect(severityMeta('critical').status).toBe('fail');
  });
});
