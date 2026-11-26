import { describe, expect, it } from 'vitest';
import { cryptoRng, seededRng, type Rng } from '../password/random';
import { WORDS } from './eff-large-wordlist';
import {
  DEFAULTS,
  clampWords,
  entropyBits,
  generatePassphrase,
  optionsFromParams,
  separatorText,
} from './logic';

describe('EFF large word list', () => {
  it('has 7776 unique lower-case words in dice order', () => {
    expect(WORDS).toHaveLength(7776);
    expect(new Set(WORDS).size).toBe(7776);
    expect(WORDS[0]).toBe('abacus'); // 11111
    expect(WORDS[1]).toBe('abdomen'); // 11112
    expect(WORDS[6]).toBe('ablaze'); // 11121
    expect(WORDS[7774]).toBe('zoology'); // 66665
    expect(WORDS[7775]).toBe('zoom'); // 66666
    for (const w of WORDS) expect(w).toMatch(/^[a-z-]+$/);
  });

  it('log2(7776) is 12.925 bits per word', () => {
    expect(Math.log2(WORDS.length)).toBeCloseTo(12.925, 3);
  });
});

describe('generatePassphrase', () => {
  const list = ['alpha', 'bravo', 'charlie', 'delta'];

  it('uses the requested word count (clamped 3–10)', () => {
    const rng = seededRng(1);
    for (let n = 3; n <= 10; n++)
      expect(generatePassphrase({ ...DEFAULTS, words: n }, WORDS, rng).words).toHaveLength(n);
    expect(generatePassphrase({ ...DEFAULTS, words: 1 }, WORDS, rng).words).toHaveLength(3);
    expect(generatePassphrase({ ...DEFAULTS, words: 50 }, WORDS, rng).words).toHaveLength(10);
  });

  it('picks words by rejection-sampled index', () => {
    // 2^32 % 4 = 0, so draws map straight to index = r % 4.
    const seq = [0, 1, 2, 3];
    let i = 0;
    const rng: Rng = () => seq[i++]!;
    expect(generatePassphrase({ ...DEFAULTS, words: 4 }, list, rng).text).toBe(
      'alpha-bravo-charlie-delta',
    );
  });

  it('joins with each separator', () => {
    const rng = seededRng(4);
    const sp = generatePassphrase({ ...DEFAULTS, separator: 'space' }, WORDS, rng);
    expect(sp.text).toBe(sp.words.join(' '));
    const dot = generatePassphrase({ ...DEFAULTS, separator: 'dot' }, WORDS, rng);
    expect(dot.text).toBe(dot.words.join('.'));
    const none = generatePassphrase({ ...DEFAULTS, separator: 'none' }, WORDS, rng);
    expect(none.text).toBe(none.words.join(''));
    const c = generatePassphrase({ ...DEFAULTS, separator: 'custom', custom: '_+' }, WORDS, rng);
    expect(c.text).toBe(c.words.join('_+'));
  });

  it('capitalises', () => {
    const rng = seededRng(8);
    const f = generatePassphrase({ ...DEFAULTS, caps: 'first' }, WORDS, rng);
    for (const w of f.words) expect(w[0]).toMatch(/[A-Z]/);
    for (let k = 0; k < 50; k++) {
      const u = generatePassphrase({ ...DEFAULTS, caps: 'word', words: 5 }, WORDS, rng);
      expect(u.words.filter((w) => w === w.toUpperCase())).toHaveLength(1);
    }
  });

  it('adds exactly one digit to one word', () => {
    const rng = seededRng(12);
    for (let k = 0; k < 50; k++) {
      const p = generatePassphrase({ ...DEFAULTS, number: true }, WORDS, rng);
      expect(p.text.match(/\d/g)).toHaveLength(1);
      expect(p.words.filter((w) => /\d$/.test(w))).toHaveLength(1);
    }
  });

  it('word choice is roughly uniform', () => {
    const rng = seededRng(77);
    const counts = new Map<string, number>();
    for (let k = 0; k < 10_000; k++)
      for (const w of generatePassphrase({ ...DEFAULTS, words: 4 }, list, rng).words)
        counts.set(w, (counts.get(w) ?? 0) + 1);
    for (const c of counts.values()) expect(Math.abs(c - 10_000)).toBeLessThan(400);
  });

  it('works with the crypto source', () => {
    expect(generatePassphrase(DEFAULTS, WORDS, cryptoRng()).words).toHaveLength(4);
  });
});

describe('entropy', () => {
  it('counts words, random-word caps and the digit', () => {
    expect(entropyBits(DEFAULTS, 7776)).toBeCloseTo(4 * Math.log2(7776));
    expect(entropyBits({ ...DEFAULTS, caps: 'first' }, 7776)).toBeCloseTo(4 * Math.log2(7776));
    expect(entropyBits({ ...DEFAULTS, caps: 'word' }, 7776)).toBeCloseTo(4 * Math.log2(7776) + 2);
    expect(entropyBits({ ...DEFAULTS, number: true }, 7776)).toBeCloseTo(
      4 * Math.log2(7776) + Math.log2(10) + 2,
    );
  });
});

describe('params', () => {
  it('parses and clamps', () => {
    expect(optionsFromParams({ words: '5' }).words).toBe(5);
    expect(optionsFromParams({ words: '99' }).words).toBe(10);
    expect(optionsFromParams({ words: 'x', sep: 'bogus', caps: 'bogus' })).toEqual(DEFAULTS);
    const o = optionsFromParams({ sep: 'custom', c: '#!*@', caps: 'word', num: '1' });
    expect(o).toMatchObject({ separator: 'custom', custom: '#!*', caps: 'word', number: true });
    expect(separatorText(o)).toBe('#!*');
    expect(clampWords(NaN)).toBe(4);
  });
});
