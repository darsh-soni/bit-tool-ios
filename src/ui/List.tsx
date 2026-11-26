import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { ClipboardPaste, Copy, Check } from 'lucide-preact';
import { copyText, readClipboard } from '../app/clipboard';
import { toast } from '../app/toast';

export function Section({
  header,
  footer,
  children,
  id,
}: {
  header?: ComponentChildren;
  footer?: ComponentChildren;
  children: ComponentChildren;
  id?: string;
}) {
  const hid = id ? `${id}-h` : undefined;
  return (
    <section class="section" aria-labelledby={hid}>
      {header && (
        <h2 class="section-header" id={hid}>
          {header}
        </h2>
      )}
      <div class="group">{children}</div>
      {footer && <p class="section-footer">{footer}</p>}
    </section>
  );
}

export function CopyIcon({ size = 20 }: { size?: number }) {
  return (
    <span class="copy-icon" aria-hidden="true">
      <Copy class="copy" size={size} />
      <Check class="check" size={size} />
    </span>
  );
}

/** Briefly flips `copied` for the copy→check morph. */
export function useCopied(): [boolean, (text: string, sensitive?: boolean) => Promise<void>] {
  const [copied, setCopied] = useState(false);
  const run = async (text: string, sensitive = false) => {
    if (await copyText(text, { sensitive })) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };
  return [copied, run];
}

/** Label + monospace value; the whole row copies on tap. */
export function ResultRow({
  label,
  value,
  mono = true,
  sensitive,
  trailing,
}: {
  label: string;
  value: string;
  mono?: boolean;
  sensitive?: boolean;
  trailing?: ComponentChildren;
}) {
  const [copied, copy] = useCopied();
  return (
    <button
      type="button"
      class={`row${copied ? ' copied' : ''}`}
      onClick={() => copy(value, sensitive)}
      aria-label={`${label}: ${value}. Tap to copy.`}
    >
      <span class="row-main">
        <span class="row-label" aria-hidden="true">
          {label}
        </span>
        <span
          class={`row-value${mono ? ' mono' : ''}`}
          aria-hidden="true"
          style={{ display: 'block' }}
        >
          {value}
        </span>
      </span>
      {trailing}
      <CopyIcon />
    </button>
  );
}

/** Plain tappable or static row. */
export function Row({
  icon,
  label,
  detail,
  trailing,
  href,
  onClick,
  ariaLabel,
}: {
  icon?: ComponentChildren;
  label: ComponentChildren;
  detail?: ComponentChildren;
  trailing?: ComponentChildren;
  href?: string;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const body = (
    <>
      {icon}
      <span class="row-main">
        <span style={{ display: 'block' }}>{label}</span>
        {detail && (
          <span class="t-footnote muted" style={{ display: 'block' }}>
            {detail}
          </span>
        )}
      </span>
      {trailing && <span class="row-trailing">{trailing}</span>}
    </>
  );
  if (href)
    return (
      <a class="row" href={href} aria-label={ariaLabel}>
        {body}
      </a>
    );
  if (onClick)
    return (
      <button type="button" class="row" onClick={onClick} aria-label={ariaLabel}>
        {body}
      </button>
    );
  return <div class="row">{body}</div>;
}

type InputMode = 'text' | 'decimal' | 'numeric' | 'email' | 'url' | 'search' | 'tel' | 'none';
type EnterKeyHint = 'go' | 'search' | 'done' | 'next' | 'enter' | 'send';

/** Label above a large field with a Paste button. Autocorrect etc. are off for technical input. */
export function InputRow({
  label,
  value,
  onInput,
  placeholder,
  inputMode = 'text',
  type = 'text',
  paste = true,
  multiline,
  enterKeyHint = 'go',
  onEnter,
  id,
}: {
  label: string;
  value: string;
  onInput: (v: string) => void;
  placeholder?: string;
  inputMode?: InputMode;
  type?: 'text' | 'url' | 'email' | 'search';
  paste?: boolean;
  multiline?: boolean;
  enterKeyHint?: EnterKeyHint;
  onEnter?: () => void;
  id?: string;
}) {
  const fid = id ?? `in-${label.replace(/\W+/g, '-').toLowerCase()}`;
  const common = {
    id: fid,
    class: 'input',
    value,
    placeholder,
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: false,
    autocomplete: 'off',
    onInput: (e: Event) => onInput((e.currentTarget as HTMLInputElement).value),
  } as const;
  const doPaste = async () => {
    const r = await readClipboard();
    if (r.ok) onInput(r.text.trim());
    else if (r.reason === 'empty') toast('The clipboard is empty');
    else toast('Paste was blocked. Long-press the field and choose Paste.', 3500);
  };
  return (
    <div class="input-row">
      <label class="input-label" for={fid}>
        {label}
      </label>
      <div class="input-wrap">
        {multiline ? (
          <textarea {...common} />
        ) : (
          <input
            {...common}
            type={type as 'text'}
            inputMode={inputMode}
            enterKeyHint={enterKeyHint}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && onEnter) {
                e.preventDefault();
                onEnter();
              }
            }}
          />
        )}
        {paste && (
          <button
            type="button"
            class="btn btn-secondary btn-small"
            onClick={doPaste}
            aria-label={`Paste into ${label}`}
          >
            <ClipboardPaste size={20} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function SwitchRow({
  label,
  detail,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label class="row">
      <span class="row-main">
        <span style={{ display: 'block' }}>{label}</span>
        {detail && <span class="t-footnote muted">{detail}</span>}
      </span>
      <input
        type="checkbox"
        {...{ switch: true }}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)}
      />
    </label>
  );
}
