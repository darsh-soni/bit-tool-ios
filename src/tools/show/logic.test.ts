import { describe, expect, it } from 'vitest';
import { fitSize, parseMode, roughFits } from './logic';

describe('fitSize', () => {
  it('finds the largest size that fits', () => {
    expect(fitSize((s) => s <= 137, 12, 1200)).toBe(137);
    expect(fitSize((s) => s <= 12, 12, 1200)).toBe(12);
    expect(fitSize(() => true, 12, 1200)).toBe(1200);
  });

  it('returns min when nothing fits and handles inverted bounds', () => {
    expect(fitSize(() => false, 12, 1200)).toBe(12);
    expect(fitSize(() => true, 50, 10)).toBe(50);
  });

  it('uses about log2(range) measurements', () => {
    let calls = 0;
    fitSize((s) => {
      calls++;
      return s <= 400;
    });
    expect(calls).toBeLessThanOrEqual(13);
  });
});

describe('roughFits + fitSize', () => {
  const W = 390;
  const H = 800;
  const size = (t: string, w = W, h = H) => fitSize((s) => roughFits(t, s, w, h));

  it('short text is huge, long text is smaller', () => {
    expect(size('42')).toBeGreaterThan(size('correct-horse-battery-staple'));
  });

  it('a single long word is limited by the width', () => {
    const s = size('ABCDEFGHIJ');
    expect(s * 0.6 * 10).toBeLessThanOrEqual(W);
    expect((s + 1) * 0.6 * 10).toBeGreaterThan(W);
  });

  it('wraps words onto more lines when the box is tall', () => {
    expect(roughFits('aa bb', 100, 130, 1000)).toBe(true); // two lines
    expect(roughFits('aa bb', 100, 130, 150)).toBe(false);
  });

  it('respects explicit line breaks', () => {
    expect(roughFits('a\nb\nc', 100, 1000, 300)).toBe(false);
    expect(roughFits('a\nb\nc', 100, 1000, 400)).toBe(true);
  });

  it('landscape allows a bigger single line than portrait', () => {
    expect(size('Guest Wi-Fi', 844, 390)).toBeGreaterThan(size('Guest Wi-Fi', 390, 844));
  });
});

describe('parseMode', () => {
  it('defaults to light', () => {
    expect(parseMode(undefined)).toBe('light');
    expect(parseMode('nope')).toBe('light');
    expect(parseMode('dark')).toBe('dark');
    expect(parseMode('lamp')).toBe('lamp');
  });
});
