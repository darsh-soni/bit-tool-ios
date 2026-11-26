import { describe, expect, it } from 'vitest';
import {
  TORONTO,
  formatDuration,
  formatInZone,
  formatOffset,
  isoWithOffset,
  offsetMinutes,
  parseDuration,
  parseTime,
  parseUnix,
  relative,
  wallClock,
  zoneAbbr,
  zonedToUtc,
} from './logic';

const H = 3600_000;
const utc = (s: string) => Date.parse(s);

describe('parseUnix', () => {
  it('auto-detects seconds vs milliseconds by digit count', () => {
    expect(parseUnix('1700000000')).toEqual({
      ms: 1_700_000_000_000,
      how: 'Unix seconds (10 digits)',
    });
    expect(parseUnix('1700000000123')).toEqual({
      ms: 1_700_000_000_123,
      how: 'Unix milliseconds (13 digits)',
    });
    expect(parseUnix('0')!.ms).toBe(0);
    expect(parseUnix('999999999')!.how).toMatch(/seconds \(9/);
    expect(parseUnix('100000000000')!.how).toMatch(/milliseconds \(12/);
  });

  it('accepts decimal seconds and negatives', () => {
    expect(parseUnix('1700000000.5')!.ms).toBe(1_700_000_000_500);
    expect(parseUnix('-86400')!.ms).toBe(-86_400_000);
  });

  it('rejects junk and out-of-range values', () => {
    expect(parseUnix('abc')).toBeNull();
    expect(parseUnix('12e5')).toBeNull();
    expect(parseUnix('9999999999999999')).toBeNull();
  });
});

describe('Toronto offsets and DST (Intl)', () => {
  it('EST is UTC-5, EDT is UTC-4', () => {
    expect(offsetMinutes(utc('2026-01-15T12:00:00Z'), TORONTO)).toBe(-300);
    expect(offsetMinutes(utc('2026-07-15T12:00:00Z'), TORONTO)).toBe(-240);
    expect(zoneAbbr(utc('2026-01-15T12:00:00Z'), TORONTO)).toBe('EST');
    expect(zoneAbbr(utc('2026-07-15T12:00:00Z'), TORONTO)).toBe('EDT');
  });

  // 2026: DST starts Sun 8 March 02:00 EST (07:00Z), ends Sun 1 November 02:00 EDT (06:00Z).
  it('switches to EDT at 07:00Z on 2026-03-08', () => {
    expect(offsetMinutes(utc('2026-03-08T06:59:59Z'), TORONTO)).toBe(-300);
    expect(offsetMinutes(utc('2026-03-08T07:00:00Z'), TORONTO)).toBe(-240);
    expect(formatInZone(utc('2026-03-08T06:59:59Z'), TORONTO)).toBe(
      '2026-03-08 01:59:59 EST (UTC-05:00)',
    );
    expect(formatInZone(utc('2026-03-08T07:00:00Z'), TORONTO)).toBe(
      '2026-03-08 03:00:00 EDT (UTC-04:00)',
    );
  });

  it('switches back to EST at 06:00Z on 2026-11-01', () => {
    expect(offsetMinutes(utc('2026-11-01T05:59:59Z'), TORONTO)).toBe(-240);
    expect(offsetMinutes(utc('2026-11-01T06:00:00Z'), TORONTO)).toBe(-300);
    expect(formatInZone(utc('2026-11-01T05:30:00Z'), TORONTO)).toBe(
      '2026-11-01 01:30:00 EDT (UTC-04:00)',
    );
    expect(formatInZone(utc('2026-11-01T06:30:00Z'), TORONTO)).toBe(
      '2026-11-01 01:30:00 EST (UTC-05:00)',
    );
  });

  it('2025 transition days (9 March, 2 November)', () => {
    expect(offsetMinutes(utc('2025-03-09T06:59:00Z'), TORONTO)).toBe(-300);
    expect(offsetMinutes(utc('2025-03-09T07:00:00Z'), TORONTO)).toBe(-240);
    expect(offsetMinutes(utc('2025-11-02T05:59:00Z'), TORONTO)).toBe(-240);
    expect(offsetMinutes(utc('2025-11-02T06:00:00Z'), TORONTO)).toBe(-300);
  });
});

describe('zonedToUtc (Toronto wall clock → UTC)', () => {
  const w = (s: string) => {
    const [d, t] = s.split(' ');
    const [year, month, day] = d!.split('-').map(Number);
    const [hour, minute] = t!.split(':').map(Number);
    return { year: year!, month: month!, day: day!, hour: hour!, minute: minute!, second: 0 };
  };

  it('normal winter and summer times', () => {
    expect(zonedToUtc(w('2026-01-15 09:00'), TORONTO)).toEqual({ ms: utc('2026-01-15T14:00:00Z') });
    expect(zonedToUtc(w('2026-07-15 09:00'), TORONTO)).toEqual({ ms: utc('2026-07-15T13:00:00Z') });
  });

  it('spring-forward day: before, gap and after', () => {
    expect(zonedToUtc(w('2026-03-08 01:30'), TORONTO)).toEqual({ ms: utc('2026-03-08T06:30:00Z') });
    // 02:30 doesn't exist; moved forward to 03:30 EDT = 07:30Z.
    expect(zonedToUtc(w('2026-03-08 02:30'), TORONTO)).toEqual({
      ms: utc('2026-03-08T07:30:00Z'),
      dst: 'gap',
    });
    expect(zonedToUtc(w('2026-03-08 03:30'), TORONTO)).toEqual({ ms: utc('2026-03-08T07:30:00Z') });
    expect(zonedToUtc(w('2026-03-08 12:00'), TORONTO)).toEqual({ ms: utc('2026-03-08T16:00:00Z') });
  });

  it('fall-back day: 01:30 happens twice, earlier (EDT) is returned', () => {
    expect(zonedToUtc(w('2026-11-01 00:30'), TORONTO)).toEqual({ ms: utc('2026-11-01T04:30:00Z') });
    expect(zonedToUtc(w('2026-11-01 01:30'), TORONTO)).toEqual({
      ms: utc('2026-11-01T05:30:00Z'),
      dst: 'overlap',
    });
    expect(zonedToUtc(w('2026-11-01 02:30'), TORONTO)).toEqual({ ms: utc('2026-11-01T07:30:00Z') });
  });

  it('round-trips every 15 minutes across both 2026 transition days', () => {
    for (const day of ['2026-03-07T12:00:00Z', '2026-10-31T12:00:00Z']) {
      const start = utc(day);
      for (let t = start; t < start + 48 * H; t += 15 * 60_000) {
        const wall = wallClock(t, TORONTO);
        const back = zonedToUtc({ ...wall, ms: 0 }, TORONTO);
        if (back.dst === 'overlap') expect([t, t - H]).toContain(back.ms);
        else expect(back.ms).toBe(t);
      }
    }
  });

  it('UTC zone is identity', () => {
    expect(zonedToUtc(w('2026-03-08 02:30'), 'UTC')).toEqual({ ms: utc('2026-03-08T02:30:00Z') });
  });
});

describe('parseTime', () => {
  it('reads ISO with Z or offset', () => {
    expect(parseTime('2023-11-14T22:13:20Z', 'toronto')!.ms).toBe(1_700_000_000_000);
    expect(parseTime('2023-11-14T17:13:20-05:00', 'utc')!.ms).toBe(1_700_000_000_000);
    expect(parseTime('2023-11-14T17:13:20-0500', 'utc')!.ms).toBe(1_700_000_000_000);
    expect(parseTime('2023-11-14 22:13:20 UTC', 'toronto')!.ms).toBe(1_700_000_000_000);
    expect(parseTime('2023-11-14T22:13:20.123Z', 'utc')!.ms).toBe(1_700_000_000_123);
  });

  it('reads zone-less input in the chosen zone', () => {
    expect(parseTime('2023-11-14 17:13:20', 'toronto')!.ms).toBe(1_700_000_000_000);
    expect(parseTime('2023-11-14 22:13:20', 'utc')!.ms).toBe(1_700_000_000_000);
    expect(parseTime('2026-07-01', 'toronto')!.ms).toBe(utc('2026-07-01T04:00:00Z'));
    expect(parseTime('2026-03-08 02:30', 'toronto')!.dst).toBe('gap');
    expect(parseTime('2026-11-01 01:30', 'toronto')!.dst).toBe('overlap');
  });

  it('prefers Unix for digit strings', () => {
    expect(parseTime('1700000000', 'toronto')!.how).toMatch(/seconds/);
  });

  it('rejects invalid dates', () => {
    for (const bad of ['2026-02-30', '2026-13-01', '2026-01-01 24:00', '2026-01-01T10:61', 'soon'])
      expect(parseTime(bad, 'utc'), bad).toBeNull();
    expect(parseTime('2024-02-29', 'utc')).not.toBeNull();
  });
});

describe('formatting', () => {
  it('ISO with offset', () => {
    expect(isoWithOffset(1_700_000_000_000, 'UTC')).toBe('2023-11-14T22:13:20Z');
    expect(isoWithOffset(1_700_000_000_000, TORONTO)).toBe('2023-11-14T17:13:20-05:00');
    expect(isoWithOffset(utc('2026-07-01T12:00:00.250Z'), TORONTO)).toBe(
      '2026-07-01T08:00:00.250-04:00',
    );
  });

  it('formatOffset', () => {
    expect(formatOffset(-300)).toBe('-05:00');
    expect(formatOffset(330)).toBe('+05:30');
    expect(formatOffset(0)).toBe('+00:00');
  });

  it('UTC formatting', () => {
    expect(formatInZone(1_700_000_000_000, 'UTC')).toBe('2023-11-14 22:13:20 UTC');
    expect(formatInZone(1_700_000_000_123, 'UTC', true)).toBe('2023-11-14 22:13:20.123 UTC');
  });

  it('relative', () => {
    const now = 1_700_000_000_000;
    expect(relative(now + 10_000, now)).toBe('just now');
    expect(relative(now - 2 * H, now)).toBe('2 hours ago');
    expect(relative(now + 3 * 24 * H, now)).toBe('in 3 days');
    expect(relative(now - 60_000, now)).toBe('1 minute ago');
    expect(relative(now - 400 * 24 * H, now)).toBe('1 year ago');
  });
});

describe('durations', () => {
  it('parses mixed units and signs', () => {
    expect(parseDuration('+2h 30m')).toBe(2.5 * H);
    expect(parseDuration('-3d')).toBe(-72 * H);
    expect(parseDuration('1d2h')).toBe(26 * H);
    expect(parseDuration('90 min')).toBe(90 * 60_000);
    expect(parseDuration('1 week, 2 days')).toBe(9 * 24 * H);
    expect(parseDuration('45s')).toBe(45_000);
    expect(parseDuration('1.5h')).toBe(1.5 * H);
    expect(parseDuration('2h -15m')).toBe(1.75 * H);
    expect(parseDuration('- 1h')).toBe(-H);
    expect(parseDuration('250ms')).toBe(250);
  });

  it('rejects junk', () => {
    for (const bad of ['', '2', 'h', '2 parsecs', '2h x', '2h-'])
      expect(parseDuration(bad), bad).toBeNull();
  });

  it('adds across a DST change as exact hours', () => {
    const t = parseTime('2026-03-08 01:00', 'toronto')!.ms;
    expect(formatInZone(t + parseDuration('+2h')!, TORONTO)).toBe(
      '2026-03-08 04:00:00 EDT (UTC-04:00)',
    );
  });

  it('formats', () => {
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(2.5 * H)).toBe('2 h 30 min');
    expect(formatDuration(-(26 * H + 5000))).toBe('−1 d 2 h 5 s');
    expect(formatDuration(1500)).toBe('1 s 500 ms');
  });
});
