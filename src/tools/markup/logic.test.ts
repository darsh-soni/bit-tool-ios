import { describe, expect, it } from 'vitest';
import {
  COLOURS,
  DEFAULT_COLOUR,
  addPenPoint,
  arrowHead,
  clearAll,
  clipRect,
  commit,
  emptyHistory,
  exportName,
  fitSize,
  isMeaningful,
  normRect,
  pixelate,
  redo,
  styleFor,
  toImagePoint,
  undo,
} from './logic';

describe('colours', () => {
  it('defaults to BIT orange and offers four', () => {
    expect(DEFAULT_COLOUR).toBe('#E8740C');
    expect(COLOURS.map((c) => c.label)).toEqual(['Orange', 'Red', 'White', 'Black']);
  });
});

describe('fitSize', () => {
  it('scales the long edge down to 2048', () => {
    expect(fitSize(4032, 3024)).toEqual({ w: 2048, h: 1536, scale: 2048 / 4032 });
    expect(fitSize(3024, 4032)).toEqual({ w: 1536, h: 2048, scale: 2048 / 4032 });
  });
  it('never scales up', () => {
    expect(fitSize(800, 600)).toEqual({ w: 800, h: 600, scale: 1 });
  });
  it('handles a custom max and degenerate input', () => {
    expect(fitSize(1000, 10, 100)).toEqual({ w: 100, h: 1, scale: 0.1 });
    expect(fitSize(0, 10)).toEqual({ w: 0, h: 0, scale: 1 });
  });
});

describe('styleFor', () => {
  it('scales with the photo, with minimums', () => {
    expect(styleFor(2048, 1536)).toEqual({ width: 9, text: 73, block: 32 });
    expect(styleFor(100, 100)).toEqual({ width: 3, text: 16, block: 8 });
  });
});

describe('rectangles', () => {
  it('normalises corners in any order', () => {
    expect(normRect({ x: 10, y: 20 }, { x: 4, y: 2 })).toEqual({ x: 4, y: 2, w: 6, h: 18 });
  });
  it('clips to the image and snaps to pixels', () => {
    expect(clipRect({ x: -5, y: 1.5, w: 20, h: 3.2 }, 10, 10)).toEqual({ x: 0, y: 1, w: 10, h: 4 });
    expect(clipRect({ x: 20, y: 0, w: 5, h: 5 }, 10, 10)).toBeNull();
  });
});

describe('arrowHead', () => {
  it('points back from the tip, symmetric about the shaft', () => {
    const [l, r] = arrowHead({ x: 0, y: 0 }, { x: 100, y: 0 }, 20);
    expect(l.x).toBeCloseTo(100 - 20 * Math.cos(Math.PI / 7));
    expect(r.x).toBeCloseTo(l.x);
    expect(l.y).toBeCloseTo(-r.y);
    expect(Math.abs(l.y)).toBeCloseTo(20 * Math.sin(Math.PI / 7));
  });
  it('works for vertical arrows', () => {
    const [l, r] = arrowHead({ x: 0, y: 0 }, { x: 0, y: 50 }, 10);
    expect(l.y).toBeLessThan(50);
    expect(r.y).toBeLessThan(50);
    expect(l.x).toBeCloseTo(-r.x);
  });
});

describe('toImagePoint', () => {
  const box = { left: 10, top: 100, width: 390, height: 292.5 };
  it('maps screen to image pixels', () => {
    const p = toImagePoint(10 + 195, 100 + 146.25, box, 2048, 1536);
    expect(p.x).toBeCloseTo(1024);
    expect(p.y).toBeCloseTo(768);
  });
  it('clamps outside the canvas', () => {
    expect(toImagePoint(0, 0, box, 2048, 1536)).toEqual({ x: 0, y: 0 });
    expect(toImagePoint(1000, 1000, box, 2048, 1536)).toEqual({ x: 2048, y: 1536 });
  });
});

describe('isMeaningful / addPenPoint', () => {
  const c = '#000';
  it('ignores taps and tiny boxes', () => {
    expect(
      isMeaningful({ kind: 'arrow', a: { x: 0, y: 0 }, b: { x: 3, y: 0 }, color: c, width: 2 }, 10),
    ).toBe(false);
    expect(
      isMeaningful(
        { kind: 'arrow', a: { x: 0, y: 0 }, b: { x: 30, y: 0 }, color: c, width: 2 },
        10,
      ),
    ).toBe(true);
    expect(
      isMeaningful({ kind: 'blur', a: { x: 0, y: 0 }, b: { x: 30, y: 5 }, block: 8 }, 10),
    ).toBe(false);
    expect(
      isMeaningful(
        { kind: 'rect', a: { x: 0, y: 0 }, b: { x: 30, y: 30 }, color: c, width: 2 },
        10,
      ),
    ).toBe(true);
    expect(isMeaningful({ kind: 'pen', points: [{ x: 0, y: 0 }], color: c, width: 2 }, 10)).toBe(
      false,
    );
    expect(
      isMeaningful({ kind: 'text', at: { x: 0, y: 0 }, text: '  ', color: c, size: 9 }, 10),
    ).toBe(false);
  });
  it('skips pen points that barely moved', () => {
    const pts = [{ x: 0, y: 0 }];
    expect(addPenPoint(pts, { x: 1, y: 0 })).toBe(pts);
    expect(addPenPoint(pts, { x: 3, y: 0 })).toEqual([...pts, { x: 3, y: 0 }]);
    expect(addPenPoint([], { x: 1, y: 1 })).toEqual([{ x: 1, y: 1 }]);
  });
});

describe('pixelate', () => {
  /** 4x2 RGBA image: left half black/white checker, right half solid red. */
  const img = () =>
    new Uint8ClampedArray([
      0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0,
      255, 255, 0, 0, 255, 255, 0, 0, 255,
    ]);
  it('averages each block', () => {
    const d = img();
    pixelate(d, 4, 2, { x: 0, y: 0, w: 4, h: 2 }, 2);
    // Left 2x2 block averages to mid grey.
    expect(Array.from(d.slice(0, 8))).toEqual([128, 128, 128, 255, 128, 128, 128, 255]);
    expect(Array.from(d.slice(16, 24))).toEqual([128, 128, 128, 255, 128, 128, 128, 255]);
    // Right block was solid red and stays red.
    expect(Array.from(d.slice(8, 16))).toEqual([255, 0, 0, 255, 255, 0, 0, 255]);
  });
  it('leaves pixels outside the region alone', () => {
    const d = img();
    pixelate(d, 4, 2, { x: 2, y: 0, w: 2, h: 2 }, 2);
    expect(Array.from(d)).toEqual(Array.from(img()));
    const e = img();
    pixelate(e, 4, 2, { x: 0, y: 0, w: 1, h: 2 }, 4);
    // Only column 0 is averaged (black + white).
    expect(Array.from(e.slice(0, 4))).toEqual([128, 128, 128, 255]);
    expect(Array.from(e.slice(4, 8))).toEqual([255, 255, 255, 255]);
  });
  it('ignores a region outside the image', () => {
    const d = img();
    pixelate(d, 4, 2, { x: 10, y: 10, w: 5, h: 5 }, 2);
    expect(Array.from(d)).toEqual(Array.from(img()));
  });
});

describe('history', () => {
  it('commits, undoes and redoes', () => {
    let h = emptyHistory<number>();
    h = commit(h, [1]);
    h = commit(h, [1, 2]);
    expect(h.present).toEqual([1, 2]);
    h = undo(h);
    expect(h.present).toEqual([1]);
    h = redo(h);
    expect(h.present).toEqual([1, 2]);
    h = undo(undo(h));
    expect(h.present).toEqual([]);
    expect(undo(h)).toBe(h);
    h = commit(h, [9]);
    expect(h.future).toEqual([]);
    expect(redo(h)).toBe(h);
  });
  it('makes clear undoable', () => {
    let h = commit(emptyHistory<number>(), [1, 2]);
    h = clearAll(h);
    expect(h.present).toEqual([]);
    expect(undo(h).present).toEqual([1, 2]);
    expect(clearAll(h)).toBe(h);
  });
});

describe('exportName', () => {
  it('uses local date and time', () => {
    expect(exportName(new Date(2026, 10, 27, 9, 5))).toBe('markup-2026-11-27-0905.jpg');
  });
});
