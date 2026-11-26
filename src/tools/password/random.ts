/**
 * Unbiased random integers from a 32-bit source. Shared by the password and passphrase
 * generators. The source is injectable so tests can drive it deterministically.
 */

/** Returns a uniformly random integer in [0, 2^32). */
export type Rng = () => number;

const BUF = 64;

/** Cryptographically secure source backed by crypto.getRandomValues (buffered). */
export function cryptoRng(): Rng {
  const buf = new Uint32Array(BUF);
  let i = BUF;
  return () => {
    if (i >= BUF) {
      crypto.getRandomValues(buf);
      i = 0;
    }
    return buf[i++]!;
  };
}

const TWO_32 = 0x1_0000_0000;

/**
 * Uniform integer in [0, max) by rejection sampling: draws at or above the largest
 * multiple of `max` not exceeding 2^32 are discarded, so `r % max` has no modulo bias.
 */
export function randomInt(max: number, rng: Rng): number {
  if (!Number.isInteger(max) || max < 1 || max > TWO_32) throw new RangeError(`bad max ${max}`);
  const limit = TWO_32 - (TWO_32 % max);
  for (;;) {
    const r = rng();
    if (r < limit) return r % max;
  }
}

/** Uniformly pick one element. */
export function pick<T>(items: readonly T[], rng: Rng): T {
  return items[randomInt(items.length, rng)]!;
}

/** In-place Fisher–Yates shuffle with unbiased indices. */
export function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, rng);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/** Deterministic test source (mulberry32). Never used for real secrets. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}
