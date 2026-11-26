import { useEffect, useState } from 'preact/hooks';
import { Copy, Minus, Monitor, Plus, RefreshCw } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { navigate } from '../../app/router';
import { showHandoff } from '../../app/handoff';
import { copyText } from '../../app/clipboard';
import {
  Section,
  SwitchRow,
  InputRow,
  ResultRow,
  StatusPill,
  SegmentedControl,
  ExportButton,
} from '../../ui';
import type { ExportDoc } from '../../lib/export';
import { cryptoRng } from '../password/random';
import { strengthLabel } from '../password/logic';
import { WORDS } from './eff-large-wordlist';
import {
  MAX_WORDS,
  MIN_WORDS,
  entropyBits,
  generatePassphrase,
  optionsFromParams,
  separatorText,
  type Caps,
  type Passphrase,
  type PassphraseOptions,
  type Separator,
} from './logic';
import './style.css';

const SEPS: { value: Separator; label: string }[] = [
  { value: 'hyphen', label: 'Hyphen -' },
  { value: 'space', label: 'Space' },
  { value: 'dot', label: 'Dot .' },
  { value: 'none', label: 'None' },
  { value: 'custom', label: 'Custom' },
];

const CAPS: { value: Caps; label: string }[] = [
  { value: 'none', label: 'none' },
  { value: 'first', label: 'First' },
  { value: 'word', label: 'One WORD' },
];

const rng = cryptoRng();

export default function PassphraseView() {
  const [words] = useParam('words');
  const [sep] = useParam('sep');
  const [c] = useParam('c');
  const [caps] = useParam('caps');
  const [num] = useParam('num');
  const opts = optionsFromParams({ words, sep, c, caps, num });
  const key = JSON.stringify(opts);

  // In-memory only: never in params, storage or history.
  const [pp, setPp] = useState<Passphrase | null>(null);
  const [batch, setBatch] = useState<string[]>([]);
  const regenerate = () => {
    setPp(generatePassphrase(opts, WORDS, rng));
    setBatch([]);
  };
  useEffect(regenerate, [key]);

  const bits = entropyBits(opts, WORDS.length);
  const strength = strengthLabel(bits);
  const text = pp?.text ?? '';
  const sepText = separatorText(opts);

  const set = (patch: Partial<PassphraseOptions>) => {
    const o = { ...opts, ...patch };
    updateParams({
      words: o.words === 4 ? undefined : String(o.words),
      sep: o.separator === 'hyphen' ? undefined : o.separator,
      c: o.separator === 'custom' && o.custom ? o.custom : undefined,
      caps: o.caps === 'none' ? undefined : o.caps,
      num: o.number ? '1' : undefined,
    });
  };

  const show = () => {
    if (!text) return;
    showHandoff.value = { text, sensitive: true };
    navigate('/show');
  };

  const doc = (): ExportDoc => ({
    title: 'Passphrase generated',
    inputs: [
      ['Words', String(opts.words)],
      ['Separator', SEPS.find((s) => s.value === opts.separator)!.label],
      ['Capitalisation', CAPS.find((s) => s.value === opts.caps)!.label],
      ['Number added', opts.number ? 'yes' : 'no'],
    ],
    results: [['Strength', `${strength.label} (≈ ${Math.round(bits)} bits)`]],
    notes: 'Passphrase not included. Send it to the user separately. EFF large word list.',
  });

  return (
    <ToolScreen
      id="passphrase"
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-secondary"
            disabled={!text}
            onClick={() => void copyText(text, { sensitive: true })}
          >
            <Copy size={18} aria-hidden="true" />
            Copy
          </button>
          <button type="button" class="btn btn-secondary" disabled={!text} onClick={show}>
            <Monitor size={18} aria-hidden="true" />
            Show
          </button>
          <button type="button" class="btn btn-primary" onClick={regenerate}>
            <RefreshCw size={18} aria-hidden="true" />
            New
          </button>
        </>
      }
    >
      <Section footer="Tap to copy. Never saved: it's gone when you leave this screen.">
        <div>
          <button
            type="button"
            class="passphrase-out mono"
            aria-label={`Passphrase: ${text}. Tap to copy.`}
            onClick={() => void copyText(text, { sensitive: true })}
          >
            {pp?.words.map((w, i) => (
              <span key={i}>
                {i > 0 && sepText && <span class="passphrase-sep">{sepText}</span>}
                <span class={i % 2 ? 'passphrase-word alt' : 'passphrase-word'}>{w}</span>
              </span>
            ))}
          </button>
          <div class="passphrase-meta">
            <StatusPill
              status={strength.status}
              label={strength.label}
              fix={`≈ ${Math.round(bits)} bits of entropy · ${text.length} characters`}
            />
          </div>
        </div>
      </Section>

      <Section header="Words">
        <div class="pad passphrase-count">
          <button
            type="button"
            class="btn btn-secondary btn-small"
            aria-label="Fewer words"
            disabled={opts.words <= MIN_WORDS}
            onClick={() => set({ words: opts.words - 1 })}
          >
            <Minus size={20} aria-hidden="true" />
          </button>
          <output class="mono t-title" aria-live="polite">
            {opts.words} words
          </output>
          <button
            type="button"
            class="btn btn-secondary btn-small"
            aria-label="More words"
            disabled={opts.words >= MAX_WORDS}
            onClick={() => set({ words: opts.words + 1 })}
          >
            <Plus size={20} aria-hidden="true" />
          </button>
        </div>
      </Section>

      <Section header="Separator">
        <div class="pad">
          <div class="chips" role="group" aria-label="Separator">
            {SEPS.map((s) => (
              <button
                key={s.value}
                type="button"
                class="chip"
                aria-pressed={s.value === opts.separator}
                onClick={() => set({ separator: s.value })}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        {opts.separator === 'custom' && (
          <InputRow
            label="Custom separator (up to 3 characters)"
            value={opts.custom}
            onInput={(v) => set({ custom: v.slice(0, 3) })}
            placeholder="_"
            paste={false}
            enterKeyHint="done"
          />
        )}
      </Section>

      <Section header="Capitalisation">
        <div class="pad">
          <SegmentedControl
            label="Capitalisation"
            options={CAPS}
            value={opts.caps}
            onChange={(v) => set({ caps: v })}
          />
        </div>
        <SwitchRow
          label="Add a number"
          detail="One random digit on one word"
          checked={opts.number}
          onChange={(v) => set({ number: v })}
        />
      </Section>

      <Section header="More options" footer="Each row copies on tap.">
        {batch.map((b, i) => (
          <ResultRow key={i} label={`Option ${i + 1}`} value={b} sensitive />
        ))}
        <div class="pad">
          <button
            type="button"
            class="btn btn-secondary btn-block"
            onClick={() =>
              setBatch(Array.from({ length: 5 }, () => generatePassphrase(opts, WORDS, rng).text))
            }
          >
            <RefreshCw size={18} aria-hidden="true" />
            {batch.length ? 'Five more' : 'Generate five'}
          </button>
        </div>
      </Section>

      <Section
        footer={
          <>
            Word list © Electronic Frontier Foundation,{' '}
            <a href="https://creativecommons.org/licenses/by/3.0/us/" rel="noopener noreferrer">
              CC BY 3.0 US
            </a>
            . Bundled, works offline. The note lists settings only, never the passphrase.
          </>
        }
      >
        <div class="pad">
          <ExportButton doc={doc} label="Copy settings as note" />
        </div>
      </Section>
    </ToolScreen>
  );
}
