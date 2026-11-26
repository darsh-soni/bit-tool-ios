/** Password generator: pure logic (no DOM). Randomness is injected for tests. */
import { randomInt, shuffle, type Rng } from './random';

export type Style = 'standard' | 'm365' | 'phone';
export type CharClass = 'upper' | 'lower' | 'digit' | 'symbol';

export interface PasswordOptions {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  /** Drop characters that are easy to confuse (0/O/o, 1/l/I/|, quotes, small punctuation). */
  excludeLookalikes: boolean;
  style: Style;
}

export const MIN_LENGTH = 8;
export const MAX_LENGTH = 64;

export const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const LOWER = 'abcdefghijklmnopqrstuvwxyz';
export const DIGITS = '0123456789';
/** General symbols. Quotes, backtick and backslash are left out: they break scripts and CSVs. */
export const SYMBOLS = '!@#$%^&*()-_=+[]{}:;,.?/~<>|';
/**
 * Microsoft 365 / Entra cloud passwords accept these (all are in Entra's allowed set), and
 * they're all on the first symbol page of the iPhone keyboard. Entra allows 8–256 chars and
 * needs 3 of 4 classes. verify: re-check against Microsoft's current Entra password policy page.
 */
export const M365_SYMBOLS = '-/()$&@?!';
/** Symbols with short, unambiguous spoken names (for reading a password over the phone). */
export const PHONE_SYMBOLS = '@#$%&*-+=?';
export const LOOKALIKES = '0Oo1lIi|!`\'",.;:';

export const SYMBOL_NAMES: Record<string, string> = {
  '!': 'exclamation mark',
  '@': 'at sign',
  '#': 'hash',
  $: 'dollar sign',
  '%': 'percent',
  '^': 'caret',
  '&': 'ampersand',
  '*': 'asterisk',
  '(': 'open bracket',
  ')': 'close bracket',
  '-': 'dash',
  _: 'underscore',
  '=': 'equals',
  '+': 'plus',
  '[': 'open square bracket',
  ']': 'close square bracket',
  '{': 'open curly brace',
  '}': 'close curly brace',
  ':': 'colon',
  ';': 'semicolon',
  ',': 'comma',
  '.': 'full stop',
  '?': 'question mark',
  '/': 'forward slash',
  '~': 'tilde',
  '<': 'less than',
  '>': 'greater than',
  '|': 'vertical bar',
};

export const NATO: Record<string, string> = {
  a: 'Alfa',
  b: 'Bravo',
  c: 'Charlie',
  d: 'Delta',
  e: 'Echo',
  f: 'Foxtrot',
  g: 'Golf',
  h: 'Hotel',
  i: 'India',
  j: 'Juliett',
  k: 'Kilo',
  l: 'Lima',
  m: 'Mike',
  n: 'November',
  o: 'Oscar',
  p: 'Papa',
  q: 'Quebec',
  r: 'Romeo',
  s: 'Sierra',
  t: 'Tango',
  u: 'Uniform',
  v: 'Victor',
  w: 'Whiskey',
  x: 'X-ray',
  y: 'Yankee',
  z: 'Zulu',
};

const DIGIT_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
];

export const DEFAULTS: PasswordOptions = {
  length: 16,
  upper: true,
  lower: true,
  digits: true,
  symbols: true,
  excludeLookalikes: true,
  style: 'standard',
};

/** Options a preset forces. Length and sets stay editable afterwards. */
export function presetOptions(style: Style): PasswordOptions {
  if (style === 'm365') return { ...DEFAULTS, length: 16, excludeLookalikes: true, style };
  if (style === 'phone') return { ...DEFAULTS, length: 12, excludeLookalikes: true, style };
  return { ...DEFAULTS };
}

export const clampLength = (n: number): number =>
  Number.isFinite(n) ? Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(n))) : 16;

function symbolSet(style: Style): string {
  return style === 'm365' ? M365_SYMBOLS : style === 'phone' ? PHONE_SYMBOLS : SYMBOLS;
}

/** The character pools for the chosen options, one per enabled class (empty pools dropped). */
export function pools(o: PasswordOptions): { cls: CharClass; chars: string }[] {
  const strip = o.excludeLookalikes || o.style === 'phone';
  const f = (s: string) => (strip ? [...s].filter((c) => !LOOKALIKES.includes(c)).join('') : s);
  const out: { cls: CharClass; chars: string }[] = [];
  if (o.upper) out.push({ cls: 'upper', chars: f(UPPER) });
  if (o.lower) out.push({ cls: 'lower', chars: f(LOWER) });
  if (o.digits) out.push({ cls: 'digit', chars: f(DIGITS) });
  if (o.symbols) out.push({ cls: 'symbol', chars: f(symbolSet(o.style)) });
  return out.filter((p) => p.chars.length > 0);
}

/**
 * Generate a password. One character from each chosen class is placed first, the rest are
 * drawn from the union, then the whole thing is shuffled (Fisher–Yates, unbiased indices).
 */
export function generatePassword(o: PasswordOptions, rng: Rng): string {
  const ps = pools(o);
  if (ps.length === 0) return '';
  const length = clampLength(o.length);
  const all = ps.map((p) => p.chars).join('');
  const chars: string[] = ps.slice(0, length).map((p) => p.chars[randomInt(p.chars.length, rng)]!);
  while (chars.length < length) chars.push(all[randomInt(all.length, rng)]!);
  return shuffle(chars, rng).join('');
}

/** Approximate entropy in bits: length × log2(pool size). */
export function entropyBits(o: PasswordOptions): number {
  const size = pools(o).reduce((n, p) => n + p.chars.length, 0);
  return size > 1 ? clampLength(o.length) * Math.log2(size) : 0;
}

export function strengthLabel(bits: number): { label: string; status: 'ok' | 'warn' | 'fail' } {
  if (bits < 50) return { label: 'Weak', status: 'fail' };
  if (bits < 70) return { label: 'Fair', status: 'warn' };
  if (bits < 100) return { label: 'Strong', status: 'ok' };
  return { label: 'Very strong', status: 'ok' };
}

export function classify(ch: string): CharClass {
  if (/[A-Z]/.test(ch)) return 'upper';
  if (/[a-z]/.test(ch)) return 'lower';
  if (/[0-9]/.test(ch)) return 'digit';
  return 'symbol';
}

/** Microsoft 365 / Entra cloud rule: 8–256 characters, at least 3 of the 4 classes. */
export function m365Check(pw: string): { ok: boolean; reason?: string } {
  if (pw.length < 8) return { ok: false, reason: 'Shorter than 8 characters' };
  if (pw.length > 256) return { ok: false, reason: 'Longer than 256 characters' };
  const classes = new Set([...pw].map(classify));
  if (classes.size < 3) return { ok: false, reason: 'Needs 3 of: upper, lower, digit, symbol' };
  return { ok: true };
}

/** Split into groups of `n` characters for display. */
export function groupChars(pw: string, n = 4): string[] {
  const out: string[] = [];
  for (let i = 0; i < pw.length; i += n) out.push(pw.slice(i, i + n));
  return out;
}

/** One spoken word per character: "capital Alfa", "lower bravo", "seven", "dash". */
export function phonetic(pw: string): string[] {
  return [...pw].map((ch) => {
    const cls = classify(ch);
    if (cls === 'upper') return `capital ${NATO[ch.toLowerCase()]}`;
    if (cls === 'lower') return `lower ${NATO[ch]!.toLowerCase()}`;
    if (cls === 'digit') return DIGIT_WORDS[Number(ch)]!;
    return SYMBOL_NAMES[ch] ?? `symbol ${ch}`;
  });
}

/** Parse options from hash params (never the password itself). */
export function optionsFromParams(p: {
  len?: string;
  preset?: string;
  sets?: string;
  x?: string;
}): PasswordOptions {
  const style: Style = p.preset === 'm365' || p.preset === 'phone' ? p.preset : 'standard';
  const base = presetOptions(style);
  const sets = p.sets !== undefined && /^[ulds]*$/.test(p.sets) ? p.sets : null;
  return {
    ...base,
    length: p.len && /^\d+$/.test(p.len) ? clampLength(Number(p.len)) : base.length,
    upper: sets ? sets.includes('u') : base.upper,
    lower: sets ? sets.includes('l') : base.lower,
    digits: sets ? sets.includes('d') : base.digits,
    symbols: sets ? sets.includes('s') : base.symbols,
    excludeLookalikes: p.x === '0' ? false : p.x === '1' ? true : base.excludeLookalikes,
  };
}

export function setsParam(o: PasswordOptions): string {
  return `${o.upper ? 'u' : ''}${o.lower ? 'l' : ''}${o.digits ? 'd' : ''}${o.symbols ? 's' : ''}`;
}
