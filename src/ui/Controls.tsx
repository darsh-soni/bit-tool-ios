import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { CircleCheck, CircleX, Info, TriangleExclamationPoint, X } from 'lucide-preact';

export type Status = 'ok' | 'warn' | 'fail' | 'info';

const STATUS_META = {
  ok: { icon: CircleCheck, label: 'OK' },
  warn: { icon: TriangleExclamationPoint, label: 'Warn' },
  fail: { icon: CircleX, label: 'Fail' },
  info: { icon: Info, label: 'Info' },
} as const;

/** Icon + word + optional one-line fix. Never colour alone. */
export function StatusPill({
  status,
  label,
  fix,
}: {
  status: Status;
  label?: string;
  fix?: string;
}) {
  const m = STATUS_META[status];
  const Icon = m.icon;
  return (
    <span class="status">
      <span class={`pill pill-${status}`}>
        <Icon size={14} aria-hidden="true" />
        {label ?? m.label}
      </span>
      {fix && <span class="t-footnote muted">{fix}</span>}
    </span>
  );
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const name = `seg-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <fieldset class="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

/** Native <dialog> presented as an iOS-style bottom sheet. */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ComponentChildren;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      class="sheet"
      aria-label={title}
      onClose={onClose}
      onCancel={onClose}
      onClick={(e) => {
        // Tap on the backdrop closes.
        if (e.target === ref.current) onClose();
      }}
    >
      <div class="sheet-grabber" aria-hidden="true" />
      <div class="sheet-head">
        <h2 class="t-title" style={{ margin: 0 }}>
          {title}
        </h2>
        <button type="button" class="icon-btn" onClick={onClose} aria-label="Close">
          <X size={24} aria-hidden="true" />
        </button>
      </div>
      {open && children}
    </dialog>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  sample,
  onSample,
}: {
  icon?: ComponentChildren;
  title: string;
  text?: ComponentChildren;
  sample?: string;
  onSample?: () => void;
}) {
  return (
    <div class="empty">
      {icon && <span class="empty-icon">{icon}</span>}
      <div class="empty-title">{title}</div>
      {text && <div class="t-subhead">{text}</div>}
      {sample && onSample && (
        <button type="button" class="chip" onClick={onSample}>
          Try {sample}
        </button>
      )}
    </div>
  );
}
