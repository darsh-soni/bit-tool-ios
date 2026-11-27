import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  Camera,
  Eraser,
  Grid2x2,
  Image as ImageIcon,
  MoveUpRight,
  Pen,
  Redo2,
  Share,
  Square,
  Type,
  Undo2,
} from 'lucide-preact';
import type { LucideIcon } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { toast } from '../../app/toast';
import { BottomSheet, EmptyState, InputRow } from '../../ui';
import { exportJpeg, render, samplePhoto } from './draw';
import {
  COLOURS,
  DEFAULT_COLOUR,
  addPenPoint,
  clearAll,
  commit,
  emptyHistory,
  exportName,
  fitSize,
  isMeaningful,
  redo,
  styleFor,
  toImagePoint,
  undo,
  type History,
  type Pt,
  type Shape,
  type Tool,
} from './logic';
import './style.css';

interface Photo {
  /** The photo at export resolution (long edge ≤ 2048). */
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

const TOOLS: { id: Tool; label: string; icon: LucideIcon }[] = [
  { id: 'arrow', label: 'Arrow', icon: MoveUpRight },
  { id: 'rect', label: 'Box', icon: Square },
  { id: 'pen', label: 'Pen', icon: Pen },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'blur', label: 'Blur', icon: Grid2x2 },
];

async function loadPhoto(file: File): Promise<Photo> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // iOS Safari applies the EXIF orientation when drawing, so portrait photos stay upright.
    const { w, h } = fitSize(img.naturalWidth, img.naturalHeight);
    if (!w || !h) throw new Error('That image is empty.');
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas, w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function MarkupView() {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [hist, setHist] = useState<History<Shape>>(emptyHistory);
  const [tool, setTool] = useState<Tool>('arrow');
  const [colour, setColour] = useState<string>(DEFAULT_COLOUR);
  const [textAt, setTextAt] = useState<Pt | null>(null);
  const [busy, setBusy] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  const open = (p: Photo) => {
    if (photo) photo.canvas.width = photo.canvas.height = 0;
    setPhoto(p);
    setHist(emptyHistory());
  };

  const onFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      open(await loadPhoto(file));
    } catch {
      toast("Couldn't open that image. Try a JPEG, PNG or HEIC photo.", 4000);
    }
  };

  const trySample = () => {
    const c = samplePhoto();
    open({ canvas: c, w: c.width, h: c.height });
  };

  const add = (s: Shape) => setHist((h) => commit(h, [...h.present, s]));

  const share = async () => {
    if (!photo || busy) return;
    setBusy(true);
    try {
      const blob = await exportJpeg(photo.canvas, photo.w, photo.h, hist.present);
      const name = exportName(new Date());
      const file = new File([blob], name, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          toast('Shared. Location data removed.', 2500);
        } catch (e) {
          if ((e as Error).name !== 'AbortError') throw e;
        }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        toast('Downloaded. Location data removed.', 2500);
      }
    } catch (e) {
      toast(`Couldn't export: ${e instanceof Error ? e.message : String(e)}`, 4000);
    } finally {
      setBusy(false);
    }
  };

  const pickers = (
    <>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        class="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void onFile(e)}
      />
      <input
        ref={libraryRef}
        type="file"
        accept="image/*"
        class="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void onFile(e)}
      />
    </>
  );

  if (!photo)
    return (
      <ToolScreen
        id="markup"
        actionBar={
          <>
            <button
              type="button"
              class="btn btn-secondary"
              onClick={() => libraryRef.current?.click()}
            >
              <ImageIcon size={18} aria-hidden="true" />
              Choose photo
            </button>
            <button
              type="button"
              class="btn btn-primary"
              onClick={() => cameraRef.current?.click()}
            >
              <Camera size={18} aria-hidden="true" />
              Take photo
            </button>
          </>
        }
      >
        {pickers}
        <EmptyState
          icon={<Camera size={44} aria-hidden="true" />}
          title="Mark up a photo"
          text="Add arrows, boxes, notes and blur to hide serials, faces or passwords. The export is a JPEG with location data removed. Nothing is saved in the app."
          sample="a sample photo"
          onSample={trySample}
        />
      </ToolScreen>
    );

  return (
    <ToolScreen
      id="markup"
      actions={
        <button
          type="button"
          class="btn btn-plain btn-small"
          onClick={() => {
            if (hist.present.length && !confirm('Discard this markup and pick another photo?'))
              return;
            libraryRef.current?.click();
          }}
        >
          New photo
        </button>
      }
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-secondary"
            aria-label="Undo"
            disabled={!hist.past.length}
            onClick={() => setHist(undo)}
          >
            <Undo2 size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            aria-label="Redo"
            disabled={!hist.future.length}
            onClick={() => setHist(redo)}
          >
            <Redo2 size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="btn btn-primary"
            disabled={busy}
            onClick={() => void share()}
          >
            <Share size={18} aria-hidden="true" />
            {busy ? 'Exporting…' : 'Share'}
          </button>
        </>
      }
    >
      {pickers}
      <Canvas
        photo={photo}
        shapes={hist.present}
        tool={tool}
        colour={colour}
        onShape={add}
        onText={setTextAt}
      />

      <div class="markup-tools" role="group" aria-label="Drawing tool">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            class="markup-tool"
            aria-pressed={tool === t.id}
            onClick={() => setTool(t.id)}
          >
            <t.icon size={22} aria-hidden="true" />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <div class="markup-row">
        <div class="markup-colours" role="group" aria-label="Colour">
          {COLOURS.map((c) => (
            <button
              key={c.value}
              type="button"
              class="markup-swatch"
              aria-pressed={colour === c.value}
              aria-label={c.label}
              disabled={tool === 'blur'}
              onClick={() => setColour(c.value)}
            >
              <span style={{ background: c.value }} />
            </button>
          ))}
        </div>
        <button
          type="button"
          class="btn btn-secondary btn-small"
          disabled={!hist.present.length}
          onClick={() => setHist(clearAll)}
        >
          <Eraser size={18} aria-hidden="true" />
          Clear
        </button>
      </div>

      <p class="section-footer">
        {tool === 'text'
          ? 'Tap the photo where the text should start.'
          : tool === 'blur'
            ? 'Drag over serials, faces or passwords to pixelate them. Check the result before sharing.'
            : 'Drag on the photo to draw. Undo removes the last mark.'}{' '}
        In the share sheet, “Save Image” keeps it in Photos.
      </p>

      <BottomSheet open={!!textAt} onClose={() => setTextAt(null)} title="Add text">
        {textAt && photo && (
          <TextForm
            onAdd={(text) => {
              add({
                kind: 'text',
                at: textAt,
                text,
                color: colour,
                size: styleFor(photo.w, photo.h).text,
              });
              setTextAt(null);
            }}
          />
        )}
      </BottomSheet>
    </ToolScreen>
  );
}

function TextForm({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  useEffect(() => document.getElementById('markup-text')?.focus(), []);
  const submit = () => {
    if (text.trim()) onAdd(text.trim());
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div class="group markup-sheet-group">
        <InputRow
          id="markup-text"
          label="Label"
          value={text}
          onInput={setText}
          placeholder="Port 24 → firewall"
          paste={false}
          enterKeyHint="done"
          onEnter={submit}
        />
      </div>
      <div class="pad">
        <button type="submit" class="btn btn-primary btn-block" disabled={!text.trim()}>
          Add text
        </button>
      </div>
    </form>
  );
}

function Canvas({
  photo,
  shapes,
  tool,
  colour,
  onShape,
  onText,
}: {
  photo: Photo;
  shapes: Shape[];
  tool: Tool;
  colour: string;
  onShape: (s: Shape) => void;
  onText: (p: Pt) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const draft = useRef<Shape | null>(null);
  const pointer = useRef<number | null>(null);
  const frame = useRef(0);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // Size the backing store to the displayed size × devicePixelRatio (never above the photo).
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const maxH = Math.max(240, window.innerHeight * 0.6);
      const cssW = Math.min(wrap.clientWidth, (maxH * photo.w) / photo.h);
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(Math.min(photo.w, cssW * dpr)));
      setSize({ w, h: Math.max(1, Math.round((w * photo.h) / photo.w)) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [photo]);

  const paint = () => {
    const c = ref.current;
    const ctx = c?.getContext('2d', { willReadFrequently: true });
    if (!c || !ctx || !c.width) return;
    render(ctx, photo.canvas, photo.w, photo.h, shapes, draft.current);
  };

  useEffect(paint, [photo, shapes, size]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const schedule = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(paint);
  };

  const point = (e: PointerEvent): Pt =>
    toImagePoint(e.clientX, e.clientY, ref.current!.getBoundingClientRect(), photo.w, photo.h);

  const st = styleFor(photo.w, photo.h);

  const down = (e: PointerEvent) => {
    if (pointer.current !== null) return; // ignore a second finger
    e.preventDefault();
    const p = point(e);
    if (tool === 'text') {
      onText(p);
      return;
    }
    pointer.current = e.pointerId;
    ref.current!.setPointerCapture(e.pointerId);
    draft.current =
      tool === 'pen'
        ? { kind: 'pen', points: [p], color: colour, width: st.width }
        : tool === 'blur'
          ? { kind: 'blur', a: p, b: p, block: st.block }
          : { kind: tool, a: p, b: p, color: colour, width: st.width };
    schedule();
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer.current || !draft.current) return;
    const p = point(e);
    const d = draft.current;
    if (d.kind === 'pen') draft.current = { ...d, points: addPenPoint(d.points, p) };
    else if (d.kind !== 'text') draft.current = { ...d, b: p };
    schedule();
  };

  const up = (e: PointerEvent) => {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    const d = draft.current;
    draft.current = null;
    if (d && e.type === 'pointerup' && isMeaningful(d, st.width * 2)) onShape(d);
    else schedule();
  };

  return (
    <div ref={wrapRef} class="markup-stage">
      <canvas
        ref={ref}
        class="markup-canvas"
        width={size.w}
        height={size.h}
        role="img"
        aria-label={`Photo being marked up, ${shapes.length} mark${shapes.length === 1 ? '' : 's'}. Drag to draw with the ${tool} tool.`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
    </div>
  );
}
