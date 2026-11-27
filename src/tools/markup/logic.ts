/** Photo markup: pure geometry, history and pixelation helpers (no DOM). */

export type Tool = 'arrow' | 'rect' | 'pen' | 'text' | 'blur';

export interface Pt {
  x: number;
  y: number;
}

/** All coordinates are in image pixels (the export resolution), never screen pixels. */
export type Shape =
  | { kind: 'arrow'; a: Pt; b: Pt; color: string; width: number }
  | { kind: 'rect'; a: Pt; b: Pt; color: string; width: number }
  | { kind: 'blur'; a: Pt; b: Pt; block: number }
  | { kind: 'pen'; points: Pt[]; color: string; width: number }
  | { kind: 'text'; at: Pt; text: string; color: string; size: number };

export const COLOURS = [
  { value: '#E8740C', label: 'Orange' },
  { value: '#E5262B', label: 'Red' },
  { value: '#FFFFFF', label: 'White' },
  { value: '#000000', label: 'Black' },
] as const;
export const DEFAULT_COLOUR = COLOURS[0].value;

/** Longest edge of the exported JPEG. Keeps files small and within iOS canvas limits. */
export const MAX_EDGE = 2048;

/** Scale (never up) so the long edge is at most `max`. */
export function fitSize(
  w: number,
  h: number,
  max = MAX_EDGE,
): { w: number; h: number; scale: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0, scale: 1 };
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), scale };
}

/** Line width, text size and blur block size scale with the photo so they look the same. */
export function styleFor(w: number, h: number) {
  const long = Math.max(w, h);
  return {
    width: Math.max(3, Math.round(long / 220)),
    text: Math.max(16, Math.round(long / 28)),
    block: Math.max(8, Math.round(long / 64)),
  };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Rectangle from two corners in any order. */
export function normRect(a: Pt, b: Pt): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  };
}

/** Clip a rectangle to the image and snap to whole pixels. Null when nothing is left. */
export function clipRect(r: Rect, w: number, h: number): Rect | null {
  const x0 = Math.max(0, Math.floor(r.x));
  const y0 = Math.max(0, Math.floor(r.y));
  const x1 = Math.min(w, Math.ceil(r.x + r.w));
  const y1 = Math.min(h, Math.ceil(r.y + r.h));
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/** The two back corners of an arrow head at `b`, pointing from `a` to `b`. */
export function arrowHead(a: Pt, b: Pt, size: number, spread = Math.PI / 7): [Pt, Pt] {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const p = (d: number): Pt => ({
    x: b.x - size * Math.cos(ang + d),
    y: b.y - size * Math.sin(ang + d),
  });
  return [p(-spread), p(spread)];
}

/** Map a pointer position on the displayed canvas to image pixels. */
export function toImagePoint(
  clientX: number,
  clientY: number,
  box: { left: number; top: number; width: number; height: number },
  imageW: number,
  imageH: number,
): Pt {
  const x = ((clientX - box.left) / (box.width || 1)) * imageW;
  const y = ((clientY - box.top) / (box.height || 1)) * imageH;
  return { x: Math.min(imageW, Math.max(0, x)), y: Math.min(imageH, Math.max(0, y)) };
}

/** Is the shape big enough to keep (ignores accidental taps)? */
export function isMeaningful(s: Shape, minSize: number): boolean {
  switch (s.kind) {
    case 'arrow':
      return dist(s.a, s.b) >= minSize;
    case 'rect':
    case 'blur': {
      const r = normRect(s.a, s.b);
      return r.w >= minSize && r.h >= minSize;
    }
    case 'pen':
      return s.points.length >= 2;
    case 'text':
      return s.text.trim().length > 0;
  }
}

/** Add a point to a freehand stroke only if it moved enough (keeps strokes light). */
export function addPenPoint(points: Pt[], p: Pt, minStep = 2): Pt[] {
  const last = points[points.length - 1];
  if (last && dist(last, p) < minStep) return points;
  return [...points, p];
}

/**
 * Pixelate a region of RGBA pixel data in place: each block x block cell becomes its average
 * colour. Coarse blocks make serials, faces and passwords unreadable.
 */
export function pixelate(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  region: Rect,
  block: number,
): void {
  const r = clipRect(region, width, height);
  if (!r) return;
  const b = Math.max(1, Math.round(block));
  for (let by = r.y; by < r.y + r.h; by += b) {
    for (let bx = r.x; bx < r.x + r.w; bx += b) {
      const ex = Math.min(bx + b, r.x + r.w);
      const ey = Math.min(by + b, r.y + r.h);
      let rs = 0;
      let gs = 0;
      let bs = 0;
      let as = 0;
      let n = 0;
      for (let y = by; y < ey; y++) {
        for (let x = bx; x < ex; x++) {
          const i = (y * width + x) * 4;
          rs += data[i]!;
          gs += data[i + 1]!;
          bs += data[i + 2]!;
          as += data[i + 3]!;
          n++;
        }
      }
      const avg = [rs / n, gs / n, bs / n, as / n].map(Math.round) as [
        number,
        number,
        number,
        number,
      ];
      for (let y = by; y < ey; y++) {
        for (let x = bx; x < ex; x++) {
          const i = (y * width + x) * 4;
          data[i] = avg[0];
          data[i + 1] = avg[1];
          data[i + 2] = avg[2];
          data[i + 3] = avg[3];
        }
      }
    }
  }
}

// ---------- Undo / redo ----------

export interface History<T> {
  past: T[][];
  present: T[];
  future: T[][];
}

export const emptyHistory = <T>(): History<T> => ({ past: [], present: [], future: [] });

export function commit<T>(h: History<T>, next: T[]): History<T> {
  return { past: [...h.past, h.present], present: next, future: [] };
}

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return {
    past: h.past.slice(0, -1),
    present: h.past[h.past.length - 1]!,
    future: [h.present, ...h.future],
  };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0]!, future: h.future.slice(1) };
}

/** Clear is undoable; clearing an empty drawing does nothing. */
export function clearAll<T>(h: History<T>): History<T> {
  return h.present.length ? commit(h, []) : h;
}

/** markup-2026-11-27-0930.jpg (local time). */
export function exportName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `markup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.jpg`;
}
