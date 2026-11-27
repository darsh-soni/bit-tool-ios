/** Show screen helpers. Pure, no DOM. */

export type ShowMode = 'light' | 'dark' | 'lamp';

export const MODES: { value: ShowMode; label: string }[] = [
  { value: 'light', label: 'Black on white' },
  { value: 'dark', label: 'White on black' },
  { value: 'lamp', label: 'Light' },
];

export function parseMode(m: string | undefined): ShowMode {
  return m === 'dark' || m === 'lamp' ? m : 'light';
}

/**
 * Largest integer size in [min, max] for which `fits(size)` is true, by binary search.
 * Assumes `fits` is monotonic (true up to some size, false above). Returns `min` when even
 * the smallest size doesn't fit.
 */
export function fitSize(fits: (size: number) => boolean, min = 12, max = 1200): number {
  let lo = Math.ceil(min);
  let hi = Math.floor(max);
  if (hi < lo) return lo;
  if (!fits(lo)) return lo;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Rough model of whether text fits a box at a size, used by tests and as a first guess:
 * characters are ~0.6em wide, lines ~1.15em tall, words wrap at spaces and never break.
 */
export function roughFits(text: string, size: number, width: number, height: number): boolean {
  const charW = size * 0.6;
  const lineH = size * 1.15;
  let lines = 0;
  for (const para of text.split('\n')) {
    let line = 0;
    lines++;
    for (const word of para.split(/ +/)) {
      const w = word.length * charW;
      if (w > width) return false;
      const add = line === 0 ? w : charW + w;
      if (line + add > width) {
        lines++;
        line = w;
      } else line += add;
    }
  }
  return lines * lineH <= height;
}

export const WAKE_LOCK_NOTE =
  "Screen may sleep: Wake Lock isn't available. Raise Auto-Lock in Settings › Display & Brightness.";
