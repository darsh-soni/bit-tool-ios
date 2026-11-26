import { describe, expect, it } from 'vitest';
import { cryptoRng, pick, randomInt, seededRng, shuffle, type Rng } from './random';
import {
  DEFAULTS,
  LOOKALIKES,
  M365_SYMBOLS,
  PHONE_SYMBOLS,
  SYMBOL_NAMES,
  classify,
  clampLength,
  entropyBits,
  generatePassword,
  groupChars,
  m365Check,
  optionsFromParams,
  phonetic,
  pools,
  presetOptions,
  setsParam,
  strengthLabel,
  type PasswordOptions,
} from './logic';

/** RNG that replays a fixed list of 32-bit values. */
function scripted(values: number[]): Rng & { used: () => number } {
  let i = 0;
  const f = (() => {
    if (i >= values.length) throw new Error('scripted RNG exhausted');
    return values[i++]!;
  }) as Rng & { used: () => number };
  f.used = () => i;
  return f;
}

describe('randomInt (rejection sampling)', () => {
  it('maps in-range draws with modulo', () => {
    expect(randomInt(10, scripted([0]))).toBe(0);
    expect(randomInt(10, scripted([17]))).toBe(7);
    expect(randomInt(1, scripted([123456]))).toBe(0);
  });

  it('rejects draws in the biased tail and uses the next one', () => {
    // 2^32 % 3 = 1, so the limit is 2^32 - 1 and 0xFFFFFFFF must be rejected.
    const r = scripted([0xffffffff, 5]);
    expect(randomInt(3, r)).toBe(2);
    expect(r.used()).toBe(2);
    // 2^32 % 10 = 6: the top six values are rejected, the one below is accepted.
    for (let v = 0xffffffff; v > 0xffffffff - 6; v--) {
      const s = scripted([v, 4]);
      expect(randomInt(10, s)).toBe(4);
      expect(s.used()).toBe(2);
    }
    const ok = scripted([0xffffffff - 6]);
    expect(randomInt(10, ok)).toBe((0xffffffff - 6) % 10);
  });

  it('never rejects for powers of two', () => {
    const s = scripted([0xffffffff]);
    expect(randomInt(256, s)).toBe(255);
    expect(s.used()).toBe(1);
  });

  it('every accepted residue class is the same size (exact uniformity)', () => {
    for (const max of [3, 7, 10, 26, 62, 94, 7776]) {
      const limit = 2 ** 32 - (2 ** 32 % max);
      expect(limit % max).toBe(0);
      expect(limit).toBeGreaterThan(2 ** 32 - max);
    }
  });

  it('stays in range and is roughly uniform with a seeded source (chi-square)', () => {
    const rng = seededRng(42);
    for (const max of [2, 6, 10, 62]) {
      const n = 60_000;
      const counts = new Array<number>(max).fill(0);
      for (let i = 0; i < n; i++) {
        const v = randomInt(max, rng);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(max);
        counts[v]!++;
      }
      const exp = n / max;
      const chi = counts.reduce((s, c) => s + (c - exp) ** 2 / exp, 0);
      // Generous bound: df = max-1; 3×df + 30 is far beyond the 99.9th percentile here.
      expect(chi).toBeLessThan(3 * (max - 1) + 30);
    }
  });

  it('rejects bad ranges', () => {
    expect(() => randomInt(0, seededRng(1))).toThrow();
    expect(() => randomInt(1.5, seededRng(1))).toThrow();
  });

  it('crypto source returns 32-bit integers', () => {
    const r = cryptoRng();
    for (let i = 0; i < 200; i++) {
      const v = r();
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(2 ** 32);
    }
  });
});

describe('shuffle and pick', () => {
  it('shuffle is a permutation', () => {
    const a = Array.from({ length: 50 }, (_, i) => i);
    const b = shuffle([...a], seededRng(7));
    expect([...b].sort((x, y) => x - y)).toEqual(a);
    expect(b).not.toEqual(a);
  });

  it('shuffle of 3 items hits all 6 orders about equally', () => {
    const rng = seededRng(3);
    const counts = new Map<string, number>();
    for (let i = 0; i < 12_000; i++) {
      const k = shuffle(['a', 'b', 'c'], rng).join('');
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    for (const c of counts.values()) expect(Math.abs(c - 2000)).toBeLessThan(200);
  });

  it('pick returns an element', () => {
    expect(['x', 'y']).toContain(pick(['x', 'y'], seededRng(9)));
  });
});

describe('pools', () => {
  it('drops look-alikes when asked', () => {
    const all = pools({ ...DEFAULTS, excludeLookalikes: true })
      .map((p) => p.chars)
      .join('');
    for (const c of LOOKALIKES) expect(all).not.toContain(c);
    const raw = pools({ ...DEFAULTS, excludeLookalikes: false })
      .map((p) => p.chars)
      .join('');
    for (const c of '0O1lI|') expect(raw).toContain(c);
  });

  it('M365 style uses only the M365 symbol set', () => {
    const sym = pools({ ...presetOptions('m365') }).find((p) => p.cls === 'symbol')!;
    for (const c of sym.chars) expect(M365_SYMBOLS).toContain(c);
  });

  it('phone style uses only speakable symbols and always strips look-alikes', () => {
    const o: PasswordOptions = { ...presetOptions('phone'), excludeLookalikes: false };
    const p = pools(o);
    const sym = p.find((x) => x.cls === 'symbol')!;
    for (const c of sym.chars) {
      expect(PHONE_SYMBOLS).toContain(c);
      expect(SYMBOL_NAMES[c]).toBeTruthy();
    }
    const all = p.map((x) => x.chars).join('');
    for (const c of LOOKALIKES) expect(all).not.toContain(c);
  });

  it('none selected → no pools, empty password', () => {
    const o = { ...DEFAULTS, upper: false, lower: false, digits: false, symbols: false };
    expect(pools(o)).toEqual([]);
    expect(generatePassword(o, seededRng(1))).toBe('');
    expect(entropyBits(o)).toBe(0);
  });
});

describe('generatePassword', () => {
  const combos: PasswordOptions[] = [];
  for (let m = 1; m < 16; m++)
    for (const style of ['standard', 'm365', 'phone'] as const)
      combos.push({
        ...presetOptions(style),
        upper: !!(m & 1),
        lower: !!(m & 2),
        digits: !!(m & 4),
        symbols: !!(m & 8),
      });

  it('has the right length, only allowed chars and every chosen class', () => {
    const rng = seededRng(11);
    for (const o of combos) {
      const allowed = pools(o)
        .map((p) => p.chars)
        .join('');
      for (const length of [8, 9, 16, 33, 64]) {
        for (let k = 0; k < 20; k++) {
          const pw = generatePassword({ ...o, length }, rng);
          expect(pw).toHaveLength(length);
          for (const c of pw) expect(allowed).toContain(c);
          for (const p of pools(o)) expect([...pw].some((c) => p.chars.includes(c))).toBe(true);
        }
      }
    }
  });

  it('clamps length to 8–64', () => {
    const rng = seededRng(5);
    expect(generatePassword({ ...DEFAULTS, length: 2 }, rng)).toHaveLength(8);
    expect(generatePassword({ ...DEFAULTS, length: 500 }, rng)).toHaveLength(64);
  });

  it('the required characters are not stuck at the front', () => {
    const rng = seededRng(99);
    const o = { ...DEFAULTS, length: 8 };
    let firstIsUpper = 0;
    const n = 4000;
    for (let i = 0; i < n; i++)
      if (classify(generatePassword(o, rng)[0]!) === 'upper') firstIsUpper++;
    // Upper is roughly a quarter of the pool; without the shuffle it would be 100%.
    expect(firstIsUpper / n).toBeGreaterThan(0.2);
    expect(firstIsUpper / n).toBeLessThan(0.45);
  });

  it('M365 preset passwords always pass the Entra rule', () => {
    const rng = seededRng(2024);
    for (let i = 0; i < 300; i++)
      expect(m365Check(generatePassword(presetOptions('m365'), rng)).ok).toBe(true);
  });

  it('uses crypto by default without throwing', () => {
    const pw = generatePassword(DEFAULTS, cryptoRng());
    expect(pw).toHaveLength(16);
  });
});

describe('entropy and strength', () => {
  it('computes length × log2(pool)', () => {
    const o = { ...DEFAULTS, upper: false, lower: false, symbols: false, excludeLookalikes: false };
    expect(entropyBits({ ...o, length: 10 })).toBeCloseTo(10 * Math.log2(10));
    const full = { ...DEFAULTS, excludeLookalikes: false };
    expect(entropyBits(full)).toBeCloseTo(16 * Math.log2(26 + 26 + 10 + 28));
  });

  it('labels strength bands', () => {
    expect(strengthLabel(40).status).toBe('fail');
    expect(strengthLabel(60).status).toBe('warn');
    expect(strengthLabel(80).label).toBe('Strong');
    expect(strengthLabel(120).label).toBe('Very strong');
  });
});

describe('m365Check', () => {
  it('enforces 8–256 and 3 of 4 classes', () => {
    expect(m365Check('Ab1!').ok).toBe(false);
    expect(m365Check('abcdefgh').ok).toBe(false);
    expect(m365Check('abcdEFGH').ok).toBe(false);
    expect(m365Check('abcdEFG1').ok).toBe(true);
    expect(m365Check('abcdefg1!').ok).toBe(true);
    expect(m365Check('aA1'.repeat(86)).ok).toBe(false);
  });
});

describe('display helpers', () => {
  it('groups in fours', () => {
    expect(groupChars('abcdefghij')).toEqual(['abcd', 'efgh', 'ij']);
    expect(groupChars('')).toEqual([]);
  });

  it('classifies characters', () => {
    expect(['A', 'z', '5', '@'].map(classify)).toEqual(['upper', 'lower', 'digit', 'symbol']);
  });

  it('reads out phonetically', () => {
    expect(phonetic('Ab7-')).toEqual(['capital Alfa', 'lower bravo', 'seven', 'dash']);
    expect(phonetic('Jx0?')).toEqual(['capital Juliett', 'lower x-ray', 'zero', 'question mark']);
  });

  it('every symbol in every set has a spoken name', () => {
    for (const s of pools({ ...DEFAULTS, excludeLookalikes: false }))
      if (s.cls === 'symbol') for (const c of s.chars) expect(SYMBOL_NAMES[c]).toBeTruthy();
  });
});

describe('params', () => {
  it('reads presets and options', () => {
    const m = optionsFromParams({ len: '20', preset: 'm365' });
    expect(m.style).toBe('m365');
    expect(m.length).toBe(20);
    expect(m.excludeLookalikes).toBe(true);
    const p = optionsFromParams({ preset: 'phone' });
    expect(p.style).toBe('phone');
    expect(p.length).toBe(12);
    const c = optionsFromParams({ sets: 'ld', x: '0', len: '999' });
    expect([c.upper, c.lower, c.digits, c.symbols]).toEqual([false, true, true, false]);
    expect(c.excludeLookalikes).toBe(false);
    expect(c.length).toBe(64);
    expect(optionsFromParams({ len: 'abc', preset: 'nope' })).toEqual(DEFAULTS);
  });

  it('round-trips sets', () => {
    expect(setsParam(DEFAULTS)).toBe('ulds');
    expect(optionsFromParams({ sets: setsParam({ ...DEFAULTS, digits: false }) }).digits).toBe(
      false,
    );
  });

  it('clampLength', () => {
    expect(clampLength(3)).toBe(8);
    expect(clampLength(70)).toBe(64);
    expect(clampLength(NaN)).toBe(16);
  });
});
