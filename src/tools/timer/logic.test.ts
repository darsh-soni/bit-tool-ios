import { describe, expect, it } from 'vitest';
import {
  dateKey,
  dayBounds,
  daySummary,
  elapsed,
  formatClock,
  formatHm,
  formatHours,
  fromLocalInput,
  isRunning,
  msOnDay,
  roundUp,
  sortSegments,
  splitByDay,
  startTimer,
  stopTimer,
  summaryText,
  toLocalInput,
  validateSegments,
  type TimerLike,
} from './logic';

const at = (d: number, h: number, m = 0, s = 0) => new Date(2026, 10, d, h, m, s).getTime();
const MIN = 60_000;
const H = 3_600_000;

describe('start / stop / elapsed', () => {
  it('counts closed segments and an open one up to now', () => {
    const segs = [{ start: at(26, 9), end: at(26, 9, 30) }, { start: at(26, 10) }];
    expect(isRunning({ segments: segs })).toBe(true);
    expect(elapsed(segs, at(26, 10, 15))).toBe(45 * MIN);
  });

  it('is right after a long gap (app killed): computed from timestamps', () => {
    const segs = startTimer([], at(26, 8));
    expect(elapsed(segs, at(26, 13))).toBe(5 * H);
  });

  it('start is idempotent while running; stop closes the open segment', () => {
    let s = startTimer([], at(26, 9));
    expect(startTimer(s, at(26, 9, 5))).toBe(s);
    s = stopTimer(s, at(26, 9, 20));
    expect(s).toEqual([{ start: at(26, 9), end: at(26, 9, 20) }]);
    expect(isRunning({ segments: s })).toBe(false);
    expect(stopTimer(s, at(26, 10))).toBe(s);
    s = startTimer(s, at(26, 11));
    expect(s).toHaveLength(2);
    expect(elapsed(stopTimer(s, at(26, 11, 10)), 0)).toBe(30 * MIN);
  });

  it('never closes a segment before it started (clock moved back)', () => {
    expect(stopTimer([{ start: at(26, 9) }], at(26, 8))).toEqual([
      { start: at(26, 9), end: at(26, 9) },
    ]);
  });

  it('empty timers are not running', () => {
    expect(isRunning({ segments: [] })).toBe(false);
    expect(elapsed([], 0)).toBe(0);
  });
});

describe('days', () => {
  it('dateKey and dayBounds use local time', () => {
    expect(dateKey(at(26, 0, 0))).toBe('2026-11-26');
    expect(dateKey(at(26, 23, 59, 59))).toBe('2026-11-26');
    expect(dayBounds('2026-11-26')).toEqual([at(26, 0), at(27, 0)]);
  });

  it('splits a segment across midnight', () => {
    const m = splitByDay([{ start: at(26, 22, 30), end: at(27, 1, 15) }], 0);
    expect(m.get('2026-11-26')).toBe(90 * MIN);
    expect(m.get('2026-11-27')).toBe(75 * MIN);
  });

  it('splits a running segment spanning several days', () => {
    const m = splitByDay([{ start: at(25, 23) }], at(27, 2));
    expect(m.get('2026-11-25')).toBe(1 * H);
    expect(m.get('2026-11-26')).toBe(24 * H);
    expect(m.get('2026-11-27')).toBe(2 * H);
  });

  it('msOnDay sums only the chosen day', () => {
    const segs = [
      { start: at(26, 9), end: at(26, 10) },
      { start: at(27, 9), end: at(27, 9, 30) },
    ];
    expect(msOnDay(segs, '2026-11-26', 0)).toBe(H);
    expect(msOnDay(segs, '2026-11-28', 0)).toBe(0);
  });
});

describe('rounding and formatting', () => {
  it('rounds up to 6 or 15 minute increments', () => {
    expect(roundUp(1, 6)).toBe(6 * MIN);
    expect(roundUp(6 * MIN, 6)).toBe(6 * MIN);
    expect(roundUp(6 * MIN + 1, 6)).toBe(12 * MIN);
    expect(roundUp(16 * MIN, 15)).toBe(30 * MIN);
    expect(roundUp(0, 15)).toBe(0);
    expect(roundUp(7 * MIN + 30_000, 0)).toBe(7 * MIN + 30_000);
  });

  it('formats clocks, minutes and decimal hours', () => {
    expect(formatClock(0)).toBe('0:00:00');
    expect(formatClock(H + 5 * MIN + 9000)).toBe('1:05:09');
    expect(formatClock(-5)).toBe('0:00:00');
    expect(formatHm(59_999)).toBe('0m');
    expect(formatHm(7 * MIN)).toBe('7m');
    expect(formatHm(H + 5 * MIN)).toBe('1h 05m');
    expect(formatHours(15 * MIN)).toBe('0.25');
    expect(formatHours(6 * MIN)).toBe('0.10');
    expect(formatHours(90 * MIN)).toBe('1.50');
  });
});

describe('daySummary / summaryText', () => {
  const timers: TimerLike[] = [
    { ticket: '12345', notes: 'Printer', segments: [{ start: at(26, 9), end: at(26, 9, 7) }] },
    { ticket: '9876', notes: '', segments: [{ start: at(26, 10), end: at(26, 11, 1) }] },
    {
      ticket: '12345',
      notes: 'Follow-up',
      segments: [{ start: at(26, 14), end: at(26, 14, 20) }],
    },
    { ticket: '55555', notes: 'yesterday', segments: [{ start: at(25, 9), end: at(25, 10) }] },
  ];

  it('combines tickets, rounds each total up, sorts numerically', () => {
    const rows = daySummary(timers, '2026-11-26', 15, 0);
    expect(rows).toEqual([
      { ticket: '9876', notes: '', exact: 61 * MIN, rounded: 75 * MIN },
      { ticket: '12345', notes: 'Printer; Follow-up', exact: 27 * MIN, rounded: 30 * MIN },
    ]);
    expect(daySummary(timers, '2026-11-26', 6, 0)[1]!.rounded).toBe(30 * MIN);
    expect(daySummary(timers, '2026-11-26', 0, 0)[1]!.rounded).toBe(27 * MIN);
  });

  it('builds plain text for time entry', () => {
    const rows = daySummary(timers, '2026-11-26', 15, 0);
    expect(summaryText('2026-11-26', rows, 15)).toBe(
      [
        'Time for 2026-11-26 (rounded up to 15 min per ticket)',
        '#9876  1.25 h  (exact 1h 01m)',
        '#12345  0.50 h  (exact 27m)  Printer; Follow-up',
        'Total 1.75 h (exact 1h 28m)',
      ].join('\n'),
    );
    expect(summaryText('2026-11-26', daySummary(timers, '2026-11-26', 0, 0), 0)).toBe(
      [
        'Time for 2026-11-26 (exact)',
        '#9876  1.02 h',
        '#12345  0.45 h  Printer; Follow-up',
        'Total 1.47 h (1h 28m)',
      ].join('\n'),
    );
  });

  it('says when there is nothing', () => {
    expect(summaryText('2026-11-20', [], 6)).toBe(
      'Time for 2026-11-20 (rounded up to 6 min per ticket)\nNo time recorded.',
    );
  });
});

describe('segment editing helpers', () => {
  it('round-trips datetime-local values', () => {
    expect(toLocalInput(at(26, 9, 5))).toBe('2026-11-26T09:05');
    expect(fromLocalInput('2026-11-26T09:05')).toBe(at(26, 9, 5));
    expect(fromLocalInput('2026-11-26T09:05:30')).toBe(at(26, 9, 5, 30));
    expect(fromLocalInput('')).toBeNull();
    expect(fromLocalInput('nope')).toBeNull();
  });

  it('validates edited segments', () => {
    const now = at(26, 18);
    expect(
      validateSegments([{ start: at(26, 9), end: at(26, 10) }, { start: at(26, 11) }], now),
    ).toBeNull();
    expect(validateSegments([{ start: at(26, 10), end: at(26, 9) }], now)).toMatch(/ends before/);
    expect(
      validateSegments([{ start: at(26, 9) }, { start: at(26, 10), end: at(26, 11) }], now),
    ).toMatch(/last segment/);
    expect(
      validateSegments(
        [
          { start: at(26, 9), end: at(26, 10) },
          { start: at(26, 9, 30), end: at(26, 11) },
        ],
        now,
      ),
    ).toMatch(/overlap/);
    expect(validateSegments([{ start: at(27, 9) }], now)).toMatch(/future/);
  });

  it('sorts segments by start', () => {
    expect(sortSegments([{ start: 3 }, { start: 1, end: 2 }])).toEqual([
      { start: 1, end: 2 },
      { start: 3 },
    ]);
  });
});
