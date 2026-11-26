/** Passphrase generator: pure logic. Randomness is injected for tests. */
import { randomInt, type Rng } from '../password/random';

export type Separator = 'space' | 'hyphen' | 'dot' | 'none' | 'custom';
export type Caps = 'none' | 'first' | 'word';

export interface PassphraseOptions {
  words: number;
  separator: Separator;
  custom: string;
  caps: Caps;
  number: boolean;
}

export const MIN_WORDS = 3;
export const MAX_WORDS = 10;

export const DEFAULTS: PassphraseOptions = {
  words: 4,
  separator: 'hyphen',
  custom: '',
  caps: 'none',
  number: false,
};

export const SEPARATORS: Record<Exclude<Separator, 'custom'>, string> = {
  space: ' ',
  hyphen: '-',
  dot: '.',
  none: '',
};

export const clampWords = (n: number): number =>
  Number.isFinite(n) ? Math.min(MAX_WORDS, Math.max(MIN_WORDS, Math.round(n))) : DEFAULTS.words;

export function separatorText(o: PassphraseOptions): string {
  return o.separator === 'custom' ? o.custom.slice(0, 3) : SEPARATORS[o.separator];
}

export interface Passphrase {
  words: string[];
  text: string;
}

/**
 * Pick words uniformly (rejection-sampled indices), then apply capitalisation and the
 * optional digit. "word" caps upper-cases one random word; the number is one random digit
 * appended to one random word.
 */
export function generatePassphrase(
  o: PassphraseOptions,
  list: readonly string[],
  rng: Rng,
): Passphrase {
  const n = clampWords(o.words);
  let words = Array.from({ length: n }, () => list[randomInt(list.length, rng)]!);
  if (o.caps === 'first') words = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  if (o.caps === 'word') {
    const i = randomInt(n, rng);
    words[i] = words[i]!.toUpperCase();
  }
  if (o.number) {
    const i = randomInt(n, rng);
    words[i] = words[i]! + String(randomInt(10, rng));
  }
  return { words, text: words.join(separatorText(o)) };
}

/** Entropy in bits, assuming the attacker knows the list and these settings. */
export function entropyBits(o: PassphraseOptions, listSize: number): number {
  const n = clampWords(o.words);
  let bits = n * Math.log2(listSize);
  if (o.caps === 'word') bits += Math.log2(n);
  if (o.number) bits += Math.log2(10) + Math.log2(n);
  return bits;
}

export function optionsFromParams(p: {
  words?: string;
  sep?: string;
  c?: string;
  caps?: string;
  num?: string;
}): PassphraseOptions {
  const sep = (['space', 'hyphen', 'dot', 'none', 'custom'] as const).find((s) => s === p.sep);
  const caps = (['none', 'first', 'word'] as const).find((s) => s === p.caps);
  return {
    words: p.words && /^\d+$/.test(p.words) ? clampWords(Number(p.words)) : DEFAULTS.words,
    separator: sep ?? DEFAULTS.separator,
    custom: (p.c ?? '').slice(0, 3),
    caps: caps ?? DEFAULTS.caps,
    number: p.num === '1',
  };
}
