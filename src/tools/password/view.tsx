import { useEffect, useMemo, useState } from 'preact/hooks';
import { Copy, KeyRound, Minus, Monitor, Plus, RefreshCw } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { navigate } from '../../app/router';
import { showHandoff } from '../../app/handoff';
import { copyText } from '../../app/clipboard';
import {
  Section,
  SwitchRow,
  ResultRow,
  StatusPill,
  SegmentedControl,
  EmptyState,
  ExportButton,
} from '../../ui';
import type { ExportDoc } from '../../lib/export';
import { cryptoRng } from './random';
import {
  MAX_LENGTH,
  MIN_LENGTH,
  M365_SYMBOLS,
  PHONE_SYMBOLS,
  classify,
  entropyBits,
  generatePassword,
  groupChars,
  m365Check,
  optionsFromParams,
  phonetic,
  pools,
  presetOptions,
  setsParam,
  strengthLabel,
  type PasswordOptions,
  type Style,
} from './logic';
import './style.css';

const STYLES: { value: Style; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'm365', label: 'M365' },
  { value: 'phone', label: 'Phone' },
];

const STYLE_NOTE: Record<Style, string> = {
  standard: 'All character sets you choose, with common symbols.',
  m365: `Microsoft 365 / Entra friendly: 16 characters, all four classes, symbols only from ${M365_SYMBOLS} (first symbol page of the iPhone keyboard).`,
  phone: `Easy to read aloud: no look-alikes, symbols only from ${PHONE_SYMBOLS}, with a phonetic readout.`,
};

const rng = cryptoRng();

/** Grouped password: digits in brand colour, symbols in warn colour. The text is the info. */
function Grouped({ pw }: { pw: string }) {
  return (
    <>
      {groupChars(pw).map((g, gi) => (
        <span class="password-group" key={gi}>
          {[...g].map((c, i) => {
            const cls = classify(c);
            return (
              <span key={i} class={cls === 'digit' || cls === 'symbol' ? `ch-${cls}` : undefined}>
                {c}
              </span>
            );
          })}
        </span>
      ))}
    </>
  );
}

export default function PasswordView() {
  const [len] = useParam('len');
  const [preset] = useParam('preset');
  const [sets] = useParam('sets');
  const [x] = useParam('x');
  const opts = optionsFromParams({
    len: len || undefined,
    preset: preset || undefined,
    sets: sets || undefined,
    x: x || undefined,
  });
  const key = JSON.stringify(opts);

  // The password lives only in component state: never in params, storage or history.
  const [pw, setPw] = useState('');
  const [batch, setBatch] = useState<string[]>([]);
  const regenerate = () => {
    setPw(generatePassword(opts, rng));
    setBatch([]);
  };
  useEffect(regenerate, [key]);

  const bits = entropyBits(opts);
  const strength = strengthLabel(bits);
  const m365 = opts.style === 'm365' && pw ? m365Check(pw) : null;
  const readout = useMemo(
    () => (opts.style === 'phone' && pw ? groupChars(pw).map((g) => phonetic(g).join(', ')) : []),
    [pw, opts.style],
  );

  const set = (patch: Partial<PasswordOptions>) => {
    const o = { ...opts, ...patch };
    updateParams({
      len: o.length === presetOptions(o.style).length ? undefined : String(o.length),
      sets: setsParam(o) === 'ulds' ? undefined : setsParam(o),
      x: o.excludeLookalikes ? undefined : '0',
    });
  };

  const setStyle = (s: Style) =>
    updateParams({
      preset: s === 'standard' ? undefined : s,
      len: undefined,
      sets: undefined,
      x: undefined,
    });

  const show = () => {
    if (!pw) return;
    showHandoff.value = { text: pw, sensitive: true };
    navigate('/show');
  };

  // Export the settings only. The password itself never goes into a note.
  const doc = (): ExportDoc | null => ({
    title: 'Password generated',
    inputs: [
      ['Style', STYLES.find((s) => s.value === opts.style)!.label],
      ['Length', String(opts.length)],
      [
        'Character sets',
        pools(opts)
          .map((p) => p.cls)
          .join(', ') || 'none',
      ],
      ['Look-alikes excluded', opts.excludeLookalikes || opts.style === 'phone' ? 'yes' : 'no'],
    ],
    results: [['Strength', `${strength.label} (≈ ${Math.round(bits)} bits)`]],
    notes: 'Password not included. Send it to the user separately.',
  });

  const noSets = pools(opts).length === 0;

  return (
    <ToolScreen
      id="password"
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-secondary"
            disabled={!pw}
            onClick={() => void copyText(pw, { sensitive: true })}
          >
            <Copy size={18} aria-hidden="true" />
            Copy
          </button>
          <button type="button" class="btn btn-secondary" disabled={!pw} onClick={show}>
            <Monitor size={18} aria-hidden="true" />
            Show
          </button>
          <button type="button" class="btn btn-primary" disabled={noSets} onClick={regenerate}>
            <RefreshCw size={18} aria-hidden="true" />
            New
          </button>
        </>
      }
    >
      {noSets ? (
        <EmptyState
          icon={<KeyRound size={40} aria-hidden="true" />}
          title="Pick at least one character set"
          text="Turn on upper case, lower case, digits or symbols below."
          sample="all four sets"
          onSample={() => set({ upper: true, lower: true, digits: true, symbols: true })}
        />
      ) : (
        <Section footer="Tap the password to copy. Never saved: it's gone when you leave this screen.">
          <div>
            <button
              type="button"
              class="password-out mono"
              aria-label={`Password: ${[...pw].join(' ')}. Tap to copy.`}
              onClick={() => void copyText(pw, { sensitive: true })}
            >
              <Grouped pw={pw} />
            </button>
            <div class="password-meta">
              <StatusPill
                status={strength.status}
                label={strength.label}
                fix={`≈ ${Math.round(bits)} bits of entropy`}
              />
              {m365 && (
                <StatusPill
                  status={m365.ok ? 'ok' : 'fail'}
                  label={m365.ok ? 'Meets M365 rule' : 'Fails M365 rule'}
                  fix={m365.reason}
                />
              )}
            </div>
          </div>
        </Section>
      )}

      {readout.length > 0 && (
        <Section header="Read it out">
          <ol class="password-readout">
            {readout.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </Section>
      )}

      <Section header="Style" footer={STYLE_NOTE[opts.style]}>
        <div class="pad">
          <SegmentedControl
            label="Password style"
            options={STYLES}
            value={opts.style}
            onChange={setStyle}
          />
        </div>
      </Section>

      <Section header="Length">
        <div class="pad password-length">
          <button
            type="button"
            class="btn btn-secondary btn-small"
            aria-label="Shorter"
            disabled={opts.length <= MIN_LENGTH}
            onClick={() => set({ length: opts.length - 1 })}
          >
            <Minus size={20} aria-hidden="true" />
          </button>
          <input
            type="range"
            min={MIN_LENGTH}
            max={MAX_LENGTH}
            value={opts.length}
            aria-label="Password length"
            onInput={(e) => set({ length: Number((e.currentTarget as HTMLInputElement).value) })}
          />
          <output class="mono t-headline" aria-live="polite">
            {opts.length}
          </output>
          <button
            type="button"
            class="btn btn-secondary btn-small"
            aria-label="Longer"
            disabled={opts.length >= MAX_LENGTH}
            onClick={() => set({ length: opts.length + 1 })}
          >
            <Plus size={20} aria-hidden="true" />
          </button>
        </div>
      </Section>

      <Section header="Characters">
        <SwitchRow
          label="Upper case A–Z"
          checked={opts.upper}
          onChange={(v) => set({ upper: v })}
        />
        <SwitchRow
          label="Lower case a–z"
          checked={opts.lower}
          onChange={(v) => set({ lower: v })}
        />
        <SwitchRow label="Digits 0–9" checked={opts.digits} onChange={(v) => set({ digits: v })} />
        <SwitchRow
          label="Symbols"
          detail={pools({ ...opts, symbols: true }).find((p) => p.cls === 'symbol')?.chars}
          checked={opts.symbols}
          onChange={(v) => set({ symbols: v })}
        />
        <SwitchRow
          label="Exclude look-alikes"
          detail="0 O o 1 l I i | ! and quotes, commas, dots, colons"
          checked={opts.excludeLookalikes || opts.style === 'phone'}
          disabled={opts.style === 'phone'}
          onChange={(v) => set({ excludeLookalikes: v })}
        />
      </Section>

      <Section
        header="More options"
        footer="Pick one of these if the user needs a choice. Each row copies on tap."
      >
        {batch.map((b, i) => (
          <ResultRow key={i} label={`Option ${i + 1}`} value={b} sensitive />
        ))}
        <div class="pad">
          <button
            type="button"
            class="btn btn-secondary btn-block"
            disabled={noSets}
            onClick={() => setBatch(Array.from({ length: 5 }, () => generatePassword(opts, rng)))}
          >
            <RefreshCw size={18} aria-hidden="true" />
            {batch.length ? 'Five more' : 'Generate five'}
          </button>
        </div>
      </Section>

      <Section footer="The note lists the settings and strength only, never the password.">
        <div class="pad">
          <ExportButton doc={doc} label="Copy settings as note" />
        </div>
      </Section>
    </ToolScreen>
  );
}
