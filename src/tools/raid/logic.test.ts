import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  TB_TO_TIB,
  calc,
  fmtTB,
  fmtTiB,
  fmtX,
  minDisks,
  parseSize,
  validate,
  type Level,
} from './logic';

const c = (level: Level, disks: number, sizeTB: number, groups?: number) => {
  const r = calc({ level, disks, sizeTB, groups });
  if (!r) throw new Error('invalid');
  return r;
};

describe('capacity', () => {
  it('RAID 0', () => {
    expect(c('0', 4, 4)).toMatchObject({ rawTB: 16, usableTB: 16, efficiency: 100, tolerates: 0 });
  });
  it('RAID 1 (2-way and 3-way)', () => {
    expect(c('1', 2, 4)).toMatchObject({ usableTB: 4, efficiency: 50, tolerates: 1 });
    expect(c('1', 3, 4)).toMatchObject({ usableTB: 4, efficiency: 33.3, tolerates: 2 });
  });
  it('RAID 5', () => {
    expect(c('5', 4, 4)).toMatchObject({ usableTB: 12, efficiency: 75, tolerates: 1 });
    expect(c('5', 3, 1.92)).toMatchObject({ usableTB: 3.84, efficiency: 66.7 });
  });
  it('RAID 6', () => {
    expect(c('6', 6, 8)).toMatchObject({ usableTB: 32, efficiency: 66.7, tolerates: 2 });
    expect(c('6', 4, 2)).toMatchObject({ usableTB: 4, efficiency: 50 });
  });
  it('RAID 10', () => {
    expect(c('10', 8, 2)).toMatchObject({
      usableTB: 8,
      efficiency: 50,
      tolerates: 1,
      toleratesBest: 4,
    });
  });
  it('RAID 50', () => {
    // 2 groups of 4: 2 × 3 data disks.
    expect(c('50', 8, 4, 2)).toMatchObject({
      usableTB: 24,
      efficiency: 75,
      tolerates: 1,
      toleratesBest: 2,
    });
    // 3 groups of 3.
    expect(c('50', 9, 1, 3)).toMatchObject({ usableTB: 6, toleratesBest: 3 });
  });
  it('RAID 60', () => {
    // 2 groups of 6: 2 × 4 data disks.
    expect(c('60', 12, 10, 2)).toMatchObject({
      usableTB: 80,
      efficiency: 66.7,
      tolerates: 2,
      toleratesBest: 4,
    });
  });
  it('JBOD', () => {
    expect(c('jbod', 1, 4)).toMatchObject({ usableTB: 4, efficiency: 100, tolerates: 0 });
    expect(c('jbod', 3, 2)).toMatchObject({ usableTB: 6 });
  });
  it('TB to TiB', () => {
    expect(TB_TO_TIB).toBeCloseTo(0.9095, 4);
    expect(c('5', 4, 4).usableTiB).toBe(10.91);
    expect(c('0', 2, 0.5).usableTiB).toBe(0.91);
  });
});

describe('validation', () => {
  it('minimum disks per level', () => {
    expect(minDisks('jbod')).toBe(1);
    expect(minDisks('0')).toBe(2);
    expect(minDisks('1')).toBe(2);
    expect(minDisks('5')).toBe(3);
    expect(minDisks('6')).toBe(4);
    expect(minDisks('10')).toBe(4);
    expect(minDisks('50')).toBe(6);
    expect(minDisks('60')).toBe(8);
    expect(minDisks('50', 3)).toBe(9);
    expect(minDisks('60', 3)).toBe(12);
  });
  it('every level rejects one disk too few and accepts the minimum', () => {
    for (const { value } of LEVELS) {
      const min = minDisks(value);
      if (min > 1) expect(validate({ level: value, disks: min - 1, sizeTB: 1 }).ok).toBe(false);
      expect(validate({ level: value, disks: min, sizeTB: 1, groups: 2 }).ok).toBe(true);
    }
  });
  it('messages', () => {
    const e = (level: Level, disks: number, sizeTB = 1, groups?: number) => {
      const v = validate({ level, disks, sizeTB, groups });
      return v.ok ? '' : v.error;
    };
    expect(e('5', 2)).toBe('RAID 5 needs at least 3 disks.');
    expect(e('10', 5)).toMatch(/even number/);
    expect(e('50', 7, 1, 2)).toMatch(/don't split evenly into 2 groups/);
    expect(e('60', 8, 1, 3)).toBe('RAID 60 with 3 groups needs at least 12 disks (4 per group).');
    expect(e('50', 6, 1, 1)).toMatch(/at least 2 groups/);
    expect(e('5', 0)).toMatch(/how many disks/);
    expect(e('5', 3.5)).toMatch(/how many disks/);
    expect(e('5', 4, 0)).toMatch(/size/);
    expect(e('5', 4, NaN)).toMatch(/size/);
    expect(calc({ level: '5', disks: 2, sizeTB: 1 })).toBeNull();
  });
});

describe('fault tolerance and performance text', () => {
  it('plain English', () => {
    expect(c('0', 2, 1).faultText).toMatch(/Any disk failure loses everything/);
    expect(c('5', 4, 1).faultText).toMatch(/Survives 1 disk failure/);
    expect(c('6', 5, 1).faultText).toBe('Survives any 2 disk failures.');
    expect(c('10', 6, 1).faultText).toMatch(/up to 3 if each is in a different mirrored pair/);
    expect(c('50', 8, 1, 2).faultText).toMatch(/4 disks each/);
    expect(c('1', 3, 1).faultText).toMatch(/3-way mirror/);
  });
  it('relative performance', () => {
    expect(c('0', 4, 1)).toMatchObject({ read: 4, write: 4, writePenalty: 1 });
    expect(c('5', 4, 1)).toMatchObject({ read: 3, write: 1, writePenalty: 4 });
    expect(c('6', 6, 1)).toMatchObject({ read: 4, write: 1, writePenalty: 6 });
    expect(c('10', 8, 1)).toMatchObject({ read: 8, write: 4, writePenalty: 2 });
    expect(c('60', 12, 1, 2)).toMatchObject({ read: 8, write: 2 });
    expect(c('5', 4, 1).perfText).toMatch(/write penalty 4\)\. Rough guide/);
    expect(c('0', 2, 1).perfText).not.toMatch(/penalty/);
  });
  it('warnings', () => {
    expect(c('5', 4, 8).warnings[0]).toMatch(/Consider RAID 6/);
    expect(c('5', 4, 4).warnings).toEqual([]);
    expect(c('0', 2, 1).warnings[0]).toMatch(/backup/);
    expect(c('6', 18, 1).warnings[0]).toMatch(/wide/);
    expect(c('1', 4, 1).warnings[0]).toMatch(/2-way/);
  });
});

describe('formatting and parsing', () => {
  it('fmt', () => {
    expect(fmtTB(12)).toBe('12 TB');
    expect(fmtTB(3.84)).toBe('3.84 TB');
    expect(fmtTB(0.96)).toBe('960 GB');
    expect(fmtTiB(10.91)).toBe('10.91 TiB');
    expect(fmtTiB(0.5)).toBe('512 GiB');
    expect(fmtX(1.3333)).toBe('1.3×');
  });
  it('parseSize', () => {
    expect(parseSize('4')).toBe(4);
    expect(parseSize('1.92')).toBe(1.92);
    expect(parseSize('1,92')).toBe(1.92);
    expect(parseSize('960GB')).toBe(0.96);
    expect(parseSize('4 TB')).toBe(4);
    expect(parseSize('3.84t')).toBe(3.84);
    expect(parseSize('')).toBeNull();
    expect(parseSize('4 PB')).toBeNull();
  });
});
