import { useEffect, useRef, useState } from 'preact/hooks';
import { Camera, CameraOff, Flashlight, ImageUp, Trash } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { Section, ResultRow, EmptyState, Row } from '../../ui';
import { recordResult } from '../../app/state';
import { FORMAT_LABELS, getDetector, type Read } from './engine';

type Phase = 'idle' | 'loading' | 'scanning' | 'error';

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Camera access was denied. Allow it in iOS Settings › Apps › Safari › Camera (or tap Allow when asked), then try again. You can also scan a photo instead.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'No usable camera was found.';
  if (name === 'NotReadableError')
    return 'The camera is busy in another app. Close it and try again.';
  if (!window.isSecureContext) return 'The camera needs HTTPS.';
  return `Couldn't start the camera: ${e instanceof Error ? e.message : String(e)}`;
}

export default function Scan() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const file = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [reads, setReads] = useState<Read[]>([]);
  const [hit, setHit] = useState(false);
  const [torch, setTorch] = useState<{ supported: boolean; on: boolean }>({
    supported: false,
    on: false,
  });

  const addRead = (text: string, format: string) => {
    setHit(true);
    setTimeout(() => setHit(false), 350);
    setReads((prev) => {
      if (prev[0]?.text === text && prev[0]?.format === format) return prev; // same code still in view
      const next = [{ text, format, at: Date.now() }, ...prev.filter((r) => r.text !== text)].slice(
        0,
        30,
      );
      return next;
    });
  };

  const stop = () => {
    window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setTorch({ supported: false, on: false });
    setPhase('idle');
  };

  useEffect(() => stop, []);

  const start = async () => {
    setMessage('');
    setPhase('loading');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser has no camera API.');
      const [detector, s] = await Promise.all([
        getDetector(),
        navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        }),
      ]);
      stream.current = s;
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      const track = s.getVideoTracks()[0];
      const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
        torch?: boolean;
      };
      setTorch({ supported: !!caps.torch, on: false });
      setPhase('scanning');
      const tick = async () => {
        if (!stream.current) return;
        if (v.readyState >= 2) {
          try {
            const codes = await detector.detect(v);
            for (const c of codes) addRead(c.rawValue, c.format);
          } catch {
            /* transient frame errors are normal */
          }
        }
        timer.current = window.setTimeout(tick, 120);
      };
      void tick();
    } catch (e) {
      stop();
      setPhase('error');
      setMessage(
        e instanceof DOMException || !(e instanceof Error)
          ? cameraError(e)
          : e.message.includes('wasm') || e.message.includes('fetch')
            ? `The scanner engine couldn't load (${e.message}). Open the scanner once while online.`
            : cameraError(e),
      );
    }
  };

  const toggleTorch = async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track) return;
    const on = !torch.on;
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch({ supported: true, on });
    } catch {
      setTorch({ supported: false, on: false });
    }
  };

  const scanPhoto = async (f: File) => {
    setMessage('');
    try {
      const detector = await getDetector();
      const bmp = await createImageBitmap(f);
      const codes = await detector.detect(bmp);
      bmp.close();
      if (codes.length === 0)
        setMessage(
          'No barcode found in that photo. Try closer, sharper, with the code filling more of the frame.',
        );
      for (const c of codes) addRead(c.rawValue, c.format);
    } catch (e) {
      setMessage(`Couldn't read that photo: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  useEffect(() => {
    if (reads[0]) {
      const r = reads[0];
      void recordResult({
        toolId: 'scan',
        title: `${FORMAT_LABELS[r.format] ?? r.format}: ${r.text.slice(0, 40)}`,
        summary: 'Scanner',
        href: '#/scan',
      });
    }
  }, [reads[0]?.at]);

  const scanning = phase === 'scanning';
  return (
    <ToolScreen
      id="scan"
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" onClick={() => file.current?.click()}>
            <ImageUp size={18} aria-hidden="true" />
            Scan photo
          </button>
          {scanning ? (
            <button type="button" class="btn btn-primary" onClick={stop}>
              <CameraOff size={18} aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              class="btn btn-primary"
              disabled={phase === 'loading'}
              onClick={() => void start()}
            >
              <Camera size={18} aria-hidden="true" />
              {phase === 'loading' ? 'Starting…' : 'Scan'}
            </button>
          )}
        </>
      }
    >
      <div class="scan-view" hidden={!scanning && phase !== 'loading'}>
        <video ref={video} playsInline muted autoplay aria-label="Camera preview" />
        <div class={`scan-reticle${hit ? ' hit' : ''}`} aria-hidden="true" />
        <div class="scan-status" aria-live="polite">
          {phase === 'loading'
            ? 'Starting camera and loading the scanner engine…'
            : 'Point at a barcode, QR or Data Matrix'}
        </div>
        {torch.supported && (
          <button
            type="button"
            class="icon-btn"
            style={{
              position: 'absolute',
              top: '8px',
              right: '8px',
              background: 'rgb(0 0 0 / 0.5)',
              color: '#fff',
            }}
            aria-pressed={torch.on}
            aria-label={torch.on ? 'Turn torch off' : 'Turn torch on'}
            onClick={() => void toggleTorch()}
          >
            <Flashlight size={22} aria-hidden="true" />
          </button>
        )}
      </div>
      {!scanning && phase !== 'loading' && (
        <EmptyState
          icon={<Camera size={44} aria-hidden="true" />}
          title={phase === 'error' ? 'Camera unavailable' : 'Scanner (spike)'}
          text={
            phase === 'error'
              ? message
              : 'Reads QR, Code 128, Code 39, EAN-13 and Data Matrix with the rear camera. Tap Scan below. For tiny serial labels, Scan photo often works better: the Camera app focuses closer.'
          }
        />
      )}
      {phase !== 'error' && message && (
        <p class="section-footer" role="status">
          {message}
        </p>
      )}
      {scanning && !torch.supported && (
        <p class="section-footer">
          Torch control isn't available in Safari on this device. Use Control Centre's flashlight if
          you need light.
        </p>
      )}
      <input
        ref={file}
        type="file"
        accept="image/*"
        capture="environment"
        class="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = (e.currentTarget as HTMLInputElement).files?.[0];
          if (f) void scanPhoto(f);
          (e.currentTarget as HTMLInputElement).value = '';
        }}
      />
      {reads.length > 0 && (
        <Section header={`Decoded (${reads.length})`}>
          {reads.map((r) => (
            <ResultRow
              key={`${r.format}:${r.text}`}
              label={FORMAT_LABELS[r.format] ?? r.format}
              value={r.text}
            />
          ))}
          <Row
            icon={<Trash size={20} aria-hidden="true" />}
            label="Clear list"
            onClick={() => setReads([])}
          />
        </Section>
      )}
    </ToolScreen>
  );
}
