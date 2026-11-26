import { useEffect, useRef } from 'preact/hooks';
import { ArrowUpDown, Binary } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import { toolById } from '../../app/registry';
import { href } from '../../app/router';
import {
  Section,
  InputRow,
  SwitchRow,
  StatusPill,
  SegmentedControl,
  EmptyState,
  ExportButton,
  CopyIcon,
  useCopied,
} from '../../ui';
import type { ExportDoc, Pairs } from '../../lib/export';
import { decodeJwt, guessMode, run, type Direction, type Mode } from './logic';
import './style.css';

const MODES: { value: Mode; label: string }[] = [
  { value: 'base64', label: 'Base64' },
  { value: 'url', label: 'URL' },
  { value: 'html', label: 'HTML' },
  { value: 'hex', label: 'Hex' },
  { value: 'jwt', label: 'JWT' },
];

const DIRS: { value: Direction; label: string }[] = [
  { value: 'encode', label: 'Encode' },
  { value: 'decode', label: 'Decode' },
];

const SAMPLE = 'SGVsbG8gZnJvbSBCSVQgUG9ja2V0IPCfkYs=';

/** Multi-line output block that copies on tap. */
function Output({ label, value }: { label: string; value: string }) {
  const [copied, copy] = useCopied();
  return (
    <button
      type="button"
      class={`row encode-out${copied ? ' copied' : ''}`}
      onClick={() => void copy(value)}
      aria-label={`${label}: ${value}. Tap to copy.`}
    >
      <span class="row-main" aria-hidden="true">
        <span class="row-label">{label}</span>
        <pre class="mono">{value || ' '}</pre>
      </span>
      <CopyIcon />
    </button>
  );
}

export default function EncodeView() {
  const [q, setQ] = useParam('q');
  const [modeP] = useParam('mode');
  const [dirP] = useParam('dir');
  const [urlSafeP, setUrlSafe] = useParam('b64url');
  const [fullP, setFull] = useParam('full');

  // From Paste & detect or a deep link (q only): pick Decode and the mode. Typing never flips it.
  const typed = useRef<string | null>(null);
  useEffect(() => {
    if (q && !modeP && !dirP && q !== typed.current) {
      const g = guessMode(q);
      if (g) updateParams({ mode: g.mode, dir: g.dir });
    }
  }, [q]);

  const mode: Mode = MODES.some((m) => m.value === modeP) ? (modeP as Mode) : 'base64';
  const dir: Direction = mode === 'jwt' ? 'decode' : dirP === 'decode' ? 'decode' : 'encode';
  const flags = { urlSafe: urlSafeP === '1', fullUrl: fullP === '1' };
  const result = q ? run(mode, dir, q, flags) : null;
  const jwt = mode === 'jwt' && q ? decodeJwt(q) : null;
  const jwtTool = toolById('jwt');
  const modeLabel = MODES.find((m) => m.value === mode)!.label;

  useEffect(() => {
    if (!result?.ok) return;
    const t = setTimeout(() => {
      // Never record the content: encoded strings often hold credentials.
      void recordResult({
        toolId: 'encode',
        title: `${modeLabel} ${dir}`,
        summary: `${q.length} → ${result.text.length} characters`,
        href: `#/encode?mode=${mode}&dir=${dir}`,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [result?.ok, mode, dir]);

  const swap = () => {
    if (!result?.ok || mode === 'jwt') return;
    updateParams({ q: result.text || undefined, dir: dir === 'encode' ? 'decode' : 'encode' });
  };

  const doc = (): ExportDoc | null => {
    if (!result?.ok) return null;
    const results: Pairs =
      jwt?.ok === true
        ? [
            ['Header', jwt.parts.header],
            ['Payload', jwt.parts.payload],
            ['Signature', 'not verified'],
          ]
        : [['Output', result.text]];
    return {
      title: `${modeLabel} ${dir}`,
      inputs: [['Input', q]],
      results,
    };
  };

  return (
    <ToolScreen
      id="encode"
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-secondary"
            disabled={!result?.ok || mode === 'jwt'}
            onClick={swap}
          >
            <ArrowUpDown size={18} aria-hidden="true" />
            Swap
          </button>
          <ExportButton doc={doc} primary />
        </>
      }
    >
      <Section>
        <div class="pad stack">
          <SegmentedControl
            label="Direction"
            options={mode === 'jwt' ? DIRS.slice(1) : DIRS}
            value={dir}
            onChange={(v) => updateParams({ dir: v === 'encode' ? undefined : v })}
          />
          <div class="chips" role="group" aria-label="Encoding">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                class="chip"
                aria-pressed={m.value === mode}
                onClick={() => updateParams({ mode: m.value === 'base64' ? undefined : m.value })}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <InputRow
          label={dir === 'encode' ? 'Text to encode' : `${modeLabel} to decode`}
          value={q}
          onInput={(v) => {
            typed.current = v;
            setQ(v);
          }}
          multiline
          placeholder={dir === 'encode' ? 'Any text, emoji welcome' : 'Paste encoded text'}
        />
        {mode === 'base64' && dir === 'encode' && (
          <SwitchRow
            label="Base64url"
            detail="- and _ instead of + and /, no = padding (JWTs, URLs)"
            checked={flags.urlSafe}
            onChange={(v) => setUrlSafe(v ? '1' : '')}
          />
        )}
        {mode === 'url' && (
          <SwitchRow
            label="Whole URL"
            detail={
              flags.fullUrl
                ? 'Keeps : / ? # & = so the URL still works'
                : 'Off: encodes a single value (query parameter, path segment)'
            }
            checked={flags.fullUrl}
            onChange={(v) => setFull(v ? '1' : '')}
          />
        )}
      </Section>

      {!q && (
        <EmptyState
          icon={<Binary size={40} aria-hidden="true" />}
          title="Encode or decode text"
          text="Base64, URL, HTML entities and hex. UTF-8 safe, works offline."
          sample={SAMPLE}
          onSample={() => updateParams({ q: SAMPLE, mode: undefined, dir: 'decode' })}
        />
      )}

      {result && !result.ok && (
        <div class="pad" role="alert">
          <StatusPill status="fail" label="Can't decode" fix={result.error} />
        </div>
      )}

      {result?.ok && jwt?.ok !== true && (
        <Section header="Output" footer="Tap to copy. Swap moves the output into the input.">
          <Output label={`${modeLabel} ${dir}d`} value={result.text} />
        </Section>
      )}

      {jwt?.ok === true && (
        <Section
          header="JWT"
          footer={
            <>
              Signature not verified: anyone can decode a JWT, only the issuer can check it.
              {jwtTool?.available && (
                <>
                  {' '}
                  <a href={href('/jwt', { q })}>Open in the JWT tool</a> for claims and expiry.
                </>
              )}
            </>
          }
        >
          <Output label="Header" value={jwt.parts.header} />
          <Output label="Payload" value={jwt.parts.payload} />
        </Section>
      )}
    </ToolScreen>
  );
}
