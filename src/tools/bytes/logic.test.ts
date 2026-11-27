import { describe, expect, it } from 'vitest';
import {
  ALL_UNITS,
  UNIT_BYTES,
  aboutText,
  allUnits,
  bestUnit,
  driveExplain,
  fmt,
  formatHms,
  fromBytes,
  parseNumber,
  parseUnit,
  pretty,
  throughputMBps,
  toBytes,
  transferSeconds,
} from './logic';

describe('unit table', () => {
  it('decimal and binary prefixes', () => {
    expect(UNIT_BYTES.KB).toBe(1000);
    expect(UNIT_BYTES.MB).toBe(1_000_000);
    expect(UNIT_BYTES.GB).toBe(1_000_000_000);
    expect(UNIT_BYTES.TB).toBe(1_000_000_000_000);
    expect(UNIT_BYTES.KiB).toBe(1024);
    expect(UNIT_BYTES.MiB).toBe(1_048_576);
    expect(UNIT_BYTES.GiB).toBe(1_073_741_824);
    expect(UNIT_BYTES.TiB).toBe(1_099_511_627_776);
    expect(UNIT_BYTES.bit).toBe(0.125);
  });

  it('round-trips every unit', () => {
    for (const u of ALL_UNITS) expect(fromBytes(toBytes(123.5, u), u)).toBeCloseTo(123.5, 9);
  });
});

describe('conversions', () => {
  it('1 TB is 931.32 GiB and 0.909 TiB', () => {
    const b = toBytes(1, 'TB');
    expect(fromBytes(b, 'GiB')).toBeCloseTo(931.3225746, 6);
    expect(fromBytes(b, 'TiB')).toBeCloseTo(0.9094947, 6);
    expect(driveExplain(1, 'TB').shown).toBe('931.32 GiB');
    expect(driveExplain(4, 'TB').shown).toBe('3.64 TiB');
    expect(driveExplain(500, 'GB').shown).toBe('465.66 GiB');
  });

  it('bits and bytes', () => {
    expect(fromBytes(toBytes(1, 'MB'), 'bit')).toBe(8_000_000);
    expect(fromBytes(toBytes(8, 'bit'), 'B')).toBe(1);
  });

  it('allUnits lists every unit', () => {
    const rows = Object.fromEntries(allUnits(toBytes(1, 'GiB')));
    expect(rows.B).toBe('1,073,741,824');
    expect(rows.MiB).toBe('1,024');
    expect(rows.GB).toBe('1.074');
    expect(rows.bit).toBe('8,589,934,592');
    expect(Object.keys(rows)).toHaveLength(ALL_UNITS.length);
  });

  it('best unit and pretty', () => {
    expect(bestUnit(999, false)).toBe('B');
    expect(bestUnit(1500, false)).toBe('KB');
    expect(bestUnit(1500, true)).toBe('KiB');
    expect(pretty(toBytes(50, 'GB'), true)).toBe('46.57 GiB');
    expect(pretty(toBytes(50, 'GB'), false)).toBe('50 GB');
  });

  it('fmt', () => {
    expect(fmt(0)).toBe('0');
    expect(fmt(1234567.891)).toBe('1,234,567.891');
    expect(fmt(0.5)).toBe('0.5');
    expect(fmt(0.0000123)).toBe('0.00001230');
    expect(fmt(1e22)).toBe('1.0000e+22');
  });
});

describe('parsing', () => {
  it('numbers', () => {
    expect(parseNumber('50')).toBe(50);
    expect(parseNumber('1,000.5')).toBe(1000.5);
    expect(parseNumber('.5')).toBe(0.5);
    expect(parseNumber('1.5e3')).toBe(1500);
    expect(parseNumber('-1')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });

  it('units keep KB vs KiB apart', () => {
    expect(parseUnit('GB')).toBe('GB');
    expect(parseUnit('gb')).toBe('GB');
    expect(parseUnit('gib')).toBe('GiB');
    expect(parseUnit('bytes')).toBe('B');
    expect(parseUnit('bits')).toBe('bit');
    expect(parseUnit('XB')).toBeNull();
  });
});

describe('transfer time', () => {
  it('50 GB over 100 Mbps at 100% is 4000 s', () => {
    expect(transferSeconds(toBytes(50, 'GB'), 100, 'Mbps', 1)).toBe(4000);
  });

  it('applies the efficiency factor', () => {
    expect(transferSeconds(toBytes(50, 'GB'), 100, 'Mbps', 0.8)).toBe(5000);
    expect(transferSeconds(toBytes(1, 'TB'), 1, 'Gbps', 0.8)).toBe(10_000);
  });

  it('rejects zero speed and bad efficiency', () => {
    expect(transferSeconds(1, 0, 'Mbps', 0.8)).toBeNull();
    expect(transferSeconds(1, 100, 'Mbps', 0)).toBeNull();
    expect(transferSeconds(1, 100, 'Mbps', 1.5)).toBeNull();
  });

  it('throughput in MB/s', () => {
    expect(throughputMBps(100, 'Mbps', 0.8)).toBe(10);
    expect(throughputMBps(1, 'Gbps', 1)).toBe(125);
  });

  it('formats h/m/s', () => {
    expect(formatHms(0.04)).toBe('< 0.1 s');
    expect(formatHms(0.44)).toBe('0.4 s');
    expect(formatHms(45)).toBe('45 s');
    expect(formatHms(5000)).toBe('1 h 23 min 20 s');
    expect(formatHms(8100)).toBe('2 h 15 min 0 s');
    expect(formatHms(90061)).toBe('1 d 1 h 1 min 1 s');
  });

  it('plain English', () => {
    expect(aboutText(0.5)).toBe('under a second');
    expect(aboutText(1)).toBe('about 1 second');
    expect(aboutText(40)).toBe('about 40 seconds');
    expect(aboutText(600)).toBe('about 10 min');
    expect(aboutText(8100)).toBe('about 2 h 15 min');
    expect(aboutText(7200)).toBe('about 2 h');
    expect(aboutText(3 * 86400 + 4 * 3600)).toBe('about 3 days 4 h');
    expect(aboutText(86400)).toBe('about 1 day');
  });
});
