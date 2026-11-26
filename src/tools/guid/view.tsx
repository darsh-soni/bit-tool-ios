import { useEffect, useState } from 'preact/hooks';
import { Copy, Hash, Minus, Plus, RefreshCw } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import { copyText } from '../../app/clipboard';
import { Section, InputRow, ResultRow, StatusPill, EmptyState, ExportButton } from '../../ui';
import type { ExportDoc, Pairs } from '../../lib/export';
import {
  FORMATS,
  MAX_COUNT,
  MIN_COUNT,
  clampCount,
  formatGuid,
  newUuid,
  validateGuid,
  type Format,
} from './logic';

const SAMPLE = '{3F2504E0-4F89-41D3-9A0C-0305E82C3301}';

export default function GuidView() {
  const [q, setQ] = useParam('q');
  const [nP] = useParam('n');
  const [fmtP] = useParam('fmt');
  const count = nP && /^\d+$/.test(nP) ? clampCount(Number(nP)) : 1;
  const fmt: Format = FORMATS.some((f) => f.value === fmtP) ? (fmtP as Format) : 'lower';

  const [guids, setGuids] = useState<string[]>([]);
  // Opened with a GUID to check (deep link, Paste & detect): show the check first.
  const [checkFirst] = useState(() => !!q.trim());
  const generate = (n = count) => setGuids(Array.from({ length: n }, newUuid));
  useEffect(() => generate(), [count]);
  const shown = guids.map((g) => formatGuid(g, fmt));

  const v = q.trim() ? validateGuid(q) : null;
  useEffect(() => {
    if (!v?.ok) return;
    const t = setTimeout(() => {
      void recordResult({
        toolId: 'guid',
        title: v.info.canonical,
        summary: `${v.info.versionName} · ${v.info.variant}`,
        href: `#/guid?q=${v.info.canonical}`,
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [v?.ok ? v.info.canonical : null]);

  const validRows: Pairs = v?.ok
    ? [
        ['Normalised', v.info.canonical],
        ['Version', v.info.versionName],
        ['Variant', v.info.variant],
        ['Input format', v.info.inputFormat],
        ...(v.info.time ? ([['Embedded time (UTC)', v.info.time.toISOString()]] as Pairs) : []),
        ...FORMATS.filter((f) => f.value !== 'lower').map(
          (f) => [f.label, formatGuid(v.info.canonical, f.value)] as [string, string],
        ),
      ]
    : [];

  const setCount = (n: number) => updateParams({ n: n === 1 ? undefined : String(clampCount(n)) });

  const doc = (): ExportDoc | null => {
    if (v?.ok)
      return {
        title: `GUID check: ${v.info.canonical}`,
        inputs: [['Input', q.trim()]],
        results: validRows,
      };
    if (shown.length)
      return {
        title: `${shown.length} new GUID${shown.length === 1 ? '' : 's'}`,
        results: shown.join('\n'),
      };
    return null;
  };

  return (
    <ToolScreen
      id="guid"
      actionBar={
        <>
          <ExportButton doc={doc} label="Note" />
          <button
            type="button"
            class="btn btn-secondary"
            onClick={() => void copyText(shown.join('\n'))}
            aria-label={shown.length > 1 ? 'Copy all, one per line' : 'Copy'}
          >
            <Copy size={18} aria-hidden="true" />
            Copy
          </button>
          <button type="button" class="btn btn-primary" onClick={() => generate()}>
            <RefreshCw size={18} aria-hidden="true" />
            New
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: checkFirst ? 'column-reverse' : 'column' }}>
        <div>
          <Section
            header="Generate"
            footer="Random version 4 GUIDs. Each row copies on tap; Copy takes them all, one per line."
          >
            <div class="pad">
              <div class="chips" role="group" aria-label="Format">
                {FORMATS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    class="chip"
                    aria-pressed={f.value === fmt}
                    onClick={() => updateParams({ fmt: f.value === 'lower' ? undefined : f.value })}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div class="row" style={{ justifyContent: 'space-between' }}>
              <span class="row-main">
                <span class="row-label" style={{ display: 'block' }}>
                  How many
                </span>
                <span class="mono t-title">{count}</span>
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  class="btn btn-secondary btn-small"
                  aria-label="Fewer"
                  disabled={count <= MIN_COUNT}
                  onClick={() => setCount(count > 10 ? count - 10 : count - 1)}
                >
                  <Minus size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="btn btn-secondary btn-small"
                  aria-label="More"
                  disabled={count >= MAX_COUNT}
                  onClick={() => setCount(count >= 10 ? count + 10 : count + 1)}
                >
                  <Plus size={20} aria-hidden="true" />
                </button>
              </div>
            </div>
            {shown.map((g, i) => (
              <ResultRow key={guids[i]} label={shown.length > 1 ? `#${i + 1}` : 'GUID'} value={g} />
            ))}
          </Section>
        </div>

        <div>
          <Section header="Validate">
            <InputRow label="GUID to check" value={q} onInput={setQ} placeholder={SAMPLE} />
          </Section>
          {!q.trim() && (
            <EmptyState
              icon={<Hash size={40} aria-hidden="true" />}
              title="Check a GUID"
              text="Paste a tenant ID, object ID or any GUID to see its version and variant."
              sample={SAMPLE}
              onSample={() => setQ(SAMPLE)}
            />
          )}
          {v && !v.ok && (
            <div class="pad" role="alert">
              <StatusPill status="fail" label="Not a GUID" fix={v.error} />
            </div>
          )}
          {v?.ok && (
            <>
              <div class="pad">
                <StatusPill
                  status={v.info.special ? 'info' : 'ok'}
                  label={
                    v.info.special
                      ? `${v.info.special === 'nil' ? 'Nil' : 'Max'} UUID`
                      : 'Valid GUID'
                  }
                  fix={
                    v.info.special === 'nil'
                      ? 'All zeros: a placeholder, not a real ID.'
                      : v.info.special === 'max'
                        ? 'All ones: a sentinel value, not a real ID.'
                        : undefined
                  }
                />
              </div>
              <Section header="Details">
                {validRows.map(([label, value]) => (
                  <ResultRow
                    key={label}
                    label={label}
                    value={value}
                    mono={!['Version', 'Variant', 'Input format'].includes(label)}
                  />
                ))}
              </Section>
            </>
          )}
        </div>
      </div>
    </ToolScreen>
  );
}
