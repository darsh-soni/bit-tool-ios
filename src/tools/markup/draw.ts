/** Canvas rendering for Photo markup. Shapes are in image pixels; `scale` maps them to the canvas. */
import { arrowHead, clipRect, dist, normRect, pixelate, type Shape } from './logic';

const FONT = '600 {px}px -apple-system, system-ui, "Segoe UI", sans-serif';

function outlineFor(color: string): string {
  return color.toUpperCase() === '#000000' ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.6)';
}

function drawShape(ctx: CanvasRenderingContext2D, s: Shape, scale: number, draft: boolean) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (s.kind) {
    case 'blur': {
      const r = normRect(s.a, s.b);
      const dev = clipRect(
        { x: r.x * scale, y: r.y * scale, w: r.w * scale, h: r.h * scale },
        ctx.canvas.width,
        ctx.canvas.height,
      );
      if (dev) {
        const img = ctx.getImageData(dev.x, dev.y, dev.w, dev.h);
        pixelate(img.data, dev.w, dev.h, { x: 0, y: 0, w: dev.w, h: dev.h }, s.block * scale);
        ctx.putImageData(img, dev.x, dev.y);
      }
      if (draft) {
        ctx.setLineDash([6 / scale, 6 / scale]);
        ctx.lineWidth = 2 / scale;
        ctx.strokeStyle = '#ffffff';
        ctx.strokeRect(r.x, r.y, r.w, r.h);
      }
      break;
    }
    case 'rect': {
      const r = normRect(s.a, s.b);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      break;
    }
    case 'arrow': {
      const head = Math.max(s.width * 4, Math.min(dist(s.a, s.b) * 0.4, s.width * 6));
      const [l, r] = arrowHead(s.a, s.b, head);
      const back = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(s.a.x, s.a.y);
      ctx.lineTo(back.x, back.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.b.x, s.b.y);
      ctx.lineTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'pen': {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      s.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      if (s.points.length === 1) ctx.lineTo(s.points[0]!.x + 0.1, s.points[0]!.y);
      ctx.stroke();
      break;
    }
    case 'text': {
      ctx.font = FONT.replace('{px}', String(s.size));
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, s.size / 6);
      ctx.strokeStyle = outlineFor(s.color);
      ctx.fillStyle = s.color;
      ctx.strokeText(s.text, s.at.x, s.at.y);
      ctx.fillText(s.text, s.at.x, s.at.y);
      break;
    }
  }
  ctx.restore();
}

/** Draw the photo and every shape, in order (later blurs also hide earlier marks under them). */
export function render(
  ctx: CanvasRenderingContext2D,
  photo: CanvasImageSource,
  w: number,
  h: number,
  shapes: Shape[],
  draft: Shape | null = null,
) {
  const scale = ctx.canvas.width / w;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, w, h);
  for (const s of shapes) drawShape(ctx, s, scale, false);
  if (draft) drawShape(ctx, draft, scale, true);
}

/** Full-resolution JPEG. Re-encoding through a canvas drops EXIF, including GPS location. */
export async function exportJpeg(
  photo: CanvasImageSource,
  w: number,
  h: number,
  shapes: Shape[],
): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available.');
  render(ctx, photo, w, h, shapes);
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.9));
  // Free the bitmap memory straight away (iOS has a tight total canvas budget).
  c.width = c.height = 0;
  if (!blob) throw new Error("Couldn't create the JPEG.");
  return blob;
}

/** A neutral sample "equipment label" photo for trying the tool without a camera. */
export function samplePhoto(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 1200;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 1200);
  grad.addColorStop(0, '#3a4556');
  grad.addColorStop(1, '#1d2430');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1600, 1200);
  // A rack-mounted box with ports and a label.
  g.fillStyle = '#c9ced6';
  g.fillRect(160, 300, 1280, 360);
  g.fillStyle = '#9aa1ab';
  for (let i = 0; i < 12; i++) g.fillRect(240 + i * 80, 420, 56, 48);
  g.fillStyle = '#28a745';
  for (let i = 0; i < 12; i += 3) g.fillRect(256 + i * 80, 400, 12, 10);
  g.fillStyle = '#ffffff';
  g.fillRect(300, 760, 1000, 260);
  g.fillStyle = '#111111';
  g.font = '600 56px -apple-system, system-ui, sans-serif';
  g.fillText('MODEL  EX-24P', 340, 840);
  g.font = '52px ui-monospace, Menlo, monospace';
  g.fillText('S/N  EXA1B2C3D4', 340, 920);
  g.fillText('MAC  00:00:5E:00:53:01', 340, 990);
  return c;
}
