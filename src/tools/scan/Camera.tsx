/**
 * Reusable live camera + decode loop. The parent owns `active`; the camera stops itself after
 * the first read in single mode, when the page is hidden, or on error, and tells the parent
 * through `onStop` so it can flip `active` back to false.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Check, Flashlight } from 'lucide-preact';
import { FORMATS, cameraError, getDetector, type BarcodeFormat } from './engine';
import { createDeduper } from './logic';
import './style.css';

export type StopReason = 'read' | 'hidden' | 'error';

type Phase = 'idle' | 'loading' | 'scanning' | 'error';

export function Camera({
  active,
  continuous = false,
  formats = FORMATS,
  onRead,
  onStop,
  hint = 'Point at a barcode, QR or Data Matrix',
}: {
  active: boolean;
  continuous?: boolean;
  formats?: BarcodeFormat[];
  onRead: (text: string, format: string) => void;
  onStop?: (reason: StopReason) => void;
  hint?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const gen = useRef(0);
  const cb = useRef({ onRead, onStop, continuous });
  cb.current = { onRead, onStop, continuous };
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [flash, setFlash] = useState(0);
  const [torch, setTorch] = useState({ supported: false, on: false });

  const release = () => {
    gen.current++;
    window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setTorch({ supported: false, on: false });
  };

  const start = async () => {
    const my = ++gen.current;
    setMessage('');
    setPhase('loading');
    let s: MediaStream | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser has no camera API.');
      const [det, media] = await Promise.allSettled([
        getDetector(formats),
        navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        }),
      ]);
      if (media.status === 'fulfilled') s = media.value;
      if (media.status === 'rejected') throw media.reason;
      if (det.status === 'rejected') throw det.reason;
      const detector = det.value;
      if (gen.current !== my) {
        s?.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s!;
      const v = video.current!;
      v.srcObject = s!;
      await v.play();
      if (gen.current !== my) return;
      const track = s!.getVideoTracks()[0];
      const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
        torch?: boolean;
      };
      setTorch({ supported: !!caps.torch, on: false });
      setPhase('scanning');
      const fresh = createDeduper();
      const tick = async () => {
        if (gen.current !== my) return;
        if (v.readyState >= 2) {
          try {
            const codes = await detector.detect(v);
            if (gen.current !== my) return;
            for (const c of codes) {
              if (!fresh(c.rawValue, c.format, Date.now())) continue;
              setFlash((n) => n + 1);
              cb.current.onRead(c.rawValue, c.format);
              if (!cb.current.continuous) {
                release();
                setPhase('idle');
                cb.current.onStop?.('read');
                return;
              }
            }
          } catch {
            /* transient frame errors are normal */
          }
        }
        timer.current = window.setTimeout(() => void tick(), 120);
      };
      void tick();
    } catch (e) {
      s?.getTracks().forEach((t) => t.stop());
      if (gen.current !== my) return;
      release();
      setPhase('error');
      setMessage(cameraError(e));
      cb.current.onStop?.('error');
    }
  };

  useEffect(() => {
    if (active) void start();
    else setPhase((p) => (p === 'error' ? p : 'idle'));
    return release;
  }, [active, formats.join(',')]);

  // iOS keeps the camera light on in the background otherwise; stop and let the user resume.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && stream.current) {
        release();
        setPhase('idle');
        cb.current.onStop?.('hidden');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Brief tick + green frame per read (visual only: iOS web has no vibration).
  const [showTick, setShowTick] = useState(false);
  useEffect(() => {
    if (!flash) return;
    setShowTick(true);
    const t = setTimeout(() => setShowTick(false), 450);
    return () => clearTimeout(t);
  }, [flash]);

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

  const live = phase === 'scanning' || phase === 'loading';
  return (
    <>
      <div class="scan-view" hidden={!live}>
        <video ref={video} playsInline muted autoplay aria-label="Camera preview" />
        <div class={`scan-reticle${showTick ? ' hit' : ''}`} aria-hidden="true" />
        {showTick && (
          <div class="scan-tick" aria-hidden="true">
            <Check size={56} strokeWidth={3} />
          </div>
        )}
        <div class="scan-status" aria-live="polite">
          {phase === 'loading' ? 'Starting camera and loading the scanner engine…' : hint}
        </div>
        {torch.supported && (
          <button
            type="button"
            class="icon-btn scan-torch"
            aria-pressed={torch.on}
            aria-label={torch.on ? 'Turn torch off' : 'Turn torch on'}
            onClick={() => void toggleTorch()}
          >
            <Flashlight size={22} aria-hidden="true" />
          </button>
        )}
      </div>
      {phase === 'scanning' && !torch.supported && (
        <p class="section-footer">
          Torch control isn't available in Safari here. Use the Control Centre flashlight if you
          need light. Zoom isn't available either: move closer, or use Scan photo.
        </p>
      )}
      {phase === 'error' && (
        <p class="section-footer scan-error" role="alert">
          {message}
        </p>
      )}
    </>
  );
}
