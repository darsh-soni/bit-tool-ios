import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Lightbulb, Monitor, X } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { takeShowHandoff } from '../../app/handoff';
import { EmptyState, InputRow, Section, SegmentedControl } from '../../ui';
import { MODES, WAKE_LOCK_NOTE, fitSize, parseMode, type ShowMode } from './logic';
import './style.css';

type Sentinel = { release: () => Promise<void>; released?: boolean };

/** Keep the screen on while mounted; re-acquire when the app comes back to the front. */
function useWakeLock(): string {
  const [note, setNote] = useState('');
  useEffect(() => {
    const wl = (
      navigator as Navigator & {
        wakeLock?: { request: (t: 'screen') => Promise<Sentinel> };
      }
    ).wakeLock;
    if (!wl) {
      setNote(WAKE_LOCK_NOTE);
      return;
    }
    let sentinel: Sentinel | null = null;
    let alive = true;
    const acquire = async () => {
      if (document.hidden) return;
      try {
        const s = await wl.request('screen');
        if (!alive) return void s.release();
        sentinel = s;
        setNote('');
      } catch {
        setNote(WAKE_LOCK_NOTE);
      }
    };
    const onVis = () => {
      if (!document.hidden && (!sentinel || sentinel.released)) void acquire();
    };
    void acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release().catch(() => undefined);
    };
  }, []);
  return note;
}

function Overlay({
  text,
  mode,
  mono,
  onClose,
}: {
  text: string;
  mode: ShowMode;
  mono: boolean;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const el = useRef<HTMLDivElement>(null);
  const note = useWakeLock();
  const [size, setSize] = useState(48);
  const lamp = mode === 'lamp';

  const fit = () => {
    const b = box.current;
    const t = el.current;
    if (!b || !t || lamp) return;
    const maxW = b.clientWidth;
    const maxH = b.clientHeight;
    const fits = (s: number) => {
      t.style.fontSize = `${s}px`;
      return t.scrollWidth <= maxW && t.scrollHeight <= maxH;
    };
    const best = fitSize(fits, 12, Math.max(12, Math.min(maxH, 1200)));
    t.style.fontSize = `${best}px`;
    setSize(best);
  };

  useLayoutEffect(fit, [text, mode, mono]);
  useEffect(() => {
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => fit()) : null;
    if (box.current) ro?.observe(box.current);
    const onResize = () => fit();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    void document.fonts?.ready.then(() => fit());
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div
      class={`show-overlay show-${mode}`}
      role="dialog"
      aria-modal="true"
      aria-label={lamp ? 'Light' : 'Show screen'}
      onClick={onClose}
    >
      <button
        type="button"
        class="show-close"
        aria-label="Close"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <X size={28} aria-hidden="true" />
      </button>
      <div class="show-box" ref={box}>
        {!lamp && (
          <div ref={el} class={`show-text${mono ? ' mono' : ''}`} style={{ fontSize: `${size}px` }}>
            {text}
          </div>
        )}
      </div>
      <p class="show-note" role="status">
        {note ||
          (lamp
            ? "Raise brightness in Control Centre (web apps can't). Tap to close."
            : 'Tap anywhere to close')}
      </p>
    </div>
  );
}

export default function ShowView() {
  const [t] = useParam('t');
  const [m, setM] = useParam('m', 'light');
  const mode = parseMode(m);
  // Sensitive text (passwords) arrives through the in-memory handoff, never the URL.
  const [handoff] = useState(() => takeShowHandoff());
  const [text, setText] = useState(handoff?.text ?? t);
  const [sensitive, setSensitive] = useState(!!handoff?.sensitive);
  const [open, setOpen] = useState(!!handoff || !!t || mode === 'lamp');

  // A new ?t= while this screen is already open (e.g. from an iOS Shortcut) shows it.
  const firstT = useRef(t);
  useEffect(() => {
    if (t === firstT.current) return;
    firstT.current = t;
    if (t) {
      setText(t);
      setSensitive(false);
      setOpen(true);
    }
  }, [t]);

  const close = () => {
    setOpen(false);
    if (sensitive) {
      // Discard secrets as soon as they've been shown.
      setText('');
      setSensitive(false);
    }
  };

  const show = (asMode?: ShowMode) => {
    if (asMode) setM(asMode);
    if ((asMode ?? mode) !== 'lamp' && !text.trim()) return;
    setOpen(true);
  };

  return (
    <ToolScreen
      id="show"
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" onClick={() => show('lamp')}>
            <Lightbulb size={18} aria-hidden="true" />
            Light
          </button>
          <button
            type="button"
            class="btn btn-primary"
            disabled={!text.trim()}
            onClick={() => show(mode === 'lamp' ? 'light' : undefined)}
          >
            <Monitor size={18} aria-hidden="true" />
            Show
          </button>
        </>
      }
    >
      <Section
        footer={
          sensitive
            ? 'Sensitive text from another tool: it is cleared when you close the Show screen.'
            : 'Big text for reading across a room, a passcode for someone to type, or a ticket number.'
        }
      >
        <InputRow
          label="Text to show"
          value={sensitive ? '••••••••' : text}
          onInput={(v) => {
            setSensitive(false);
            setText(v);
          }}
          multiline
          placeholder="Text to show"
        />
      </Section>
      <div class="pad">
        <SegmentedControl<ShowMode>
          label="Style"
          options={MODES}
          value={mode}
          onChange={(v) => setM(v)}
        />
      </div>
      {!text && !open && (
        <EmptyState
          icon={<Monitor size={40} aria-hidden="true" />}
          title="Show screen"
          text="Text fills the screen as large as it fits and the screen stays awake. Light turns the screen into a plain white lamp."
          sample="Guest Wi-Fi"
          onSample={() => setText('Guest Wi-Fi')}
        />
      )}
      {open && <Overlay text={text} mode={mode} mono={sensitive} onClose={close} />}
    </ToolScreen>
  );
}
