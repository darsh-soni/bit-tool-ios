import { Minus, Plus, Network } from 'lucide-preact';
import { useEffect } from 'preact/hooks';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import { Section, InputRow, ResultRow, EmptyState, StatusPill, ExportButton } from '../../ui';
import type { ExportDoc, Pairs } from '../../lib/export';
import {
  calc4,
  calc6,
  contains4,
  contains6,
  defaultPrefix,
  parseInput,
  type Subnet4,
  type Subnet6,
} from './logic';

const SAMPLE = '192.168.10.37/26';

function rows4(r: Subnet4): Pairs {
  return [
    ['CIDR', r.cidr],
    ['Subnet mask', r.mask],
    ['Wildcard mask', r.wildcard],
    ['Network', r.network],
    ['Broadcast', r.broadcast ?? 'none'],
    ['First usable', r.firstUsable],
    ['Last usable', r.lastUsable],
    ['Usable hosts', r.usable.toLocaleString('en-CA')],
    ['Total addresses', r.total.toLocaleString('en-CA')],
    ['Address type', r.kind],
  ];
}

function rows6(r: Subnet6): Pairs {
  return [
    ['CIDR', r.cidr],
    ['First address', r.first],
    ['Last address', r.last],
    ['Addresses', r.size],
  ];
}

export default function SubnetView() {
  const [q, setQ] = useParam('q');
  const [p, setP] = useParam('p');
  const [check, setCheck] = useParam('c');

  const parsed = parseInput(q);
  const maxPrefix = parsed?.family === 6 ? 128 : 32;
  const prefix =
    p !== '' && /^\d+$/.test(p) && Number(p) <= maxPrefix
      ? Number(p)
      : (parsed?.prefix ?? (parsed ? defaultPrefix(parsed) : null));
  const result =
    parsed && prefix !== null
      ? parsed.family === 4
        ? calc4(parsed.address, prefix)
        : calc6(parsed.address, prefix)
      : null;
  const pairs = result ? (result.family === 4 ? rows4(result) : rows6(result)) : [];

  const inside =
    result && check.trim()
      ? result.family === 4
        ? contains4(result.network, result.prefix, check.trim())
        : contains6(result.network, result.prefix, check.trim())
      : null;

  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => {
      void recordResult({
        toolId: 'subnet',
        title: result.cidr,
        summary:
          result.family === 4
            ? `${result.usable.toLocaleString('en-CA')} usable hosts`
            : `${result.size} addresses`,
        href: `#/subnet?q=${encodeURIComponent(result.cidr)}`,
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [result?.cidr]);

  const step = (d: number) => {
    if (prefix === null) return;
    const n = Math.min(maxPrefix, Math.max(0, prefix + d));
    updateParams({ p: String(n) });
  };

  const doc = (): ExportDoc | null =>
    result
      ? {
          title: `Subnet ${result.cidr}`,
          inputs: [
            ['Input', q.trim()],
            ...(check.trim() ? ([['Check IP', check.trim()]] as Pairs) : []),
          ],
          results: [
            ...pairs,
            ...(result.family === 4 && result.note ? ([['Note', result.note]] as Pairs) : []),
            ...(inside !== null
              ? ([[`${check.trim()} in subnet`, inside ? 'yes' : 'no']] as Pairs)
              : []),
          ],
        }
      : null;

  return (
    <ToolScreen id="subnet" actionBar={<ExportButton doc={doc} primary />}>
      <Section>
        <InputRow
          label="Address / CIDR"
          value={q}
          onInput={(v) => updateParams({ q: v || undefined, p: undefined })}
          placeholder="10.0.0.5/24 or 10.0.0.5 255.255.255.0"
          inputMode="decimal"
          enterKeyHint="done"
        />
        {parsed && prefix !== null && (
          <div class="row" style={{ justifyContent: 'space-between' }}>
            <span class="row-main">
              <span class="row-label" style={{ display: 'block' }}>
                Prefix
              </span>
              <span class="mono t-title">/{prefix}</span>
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                class="btn btn-secondary btn-small"
                aria-label="Larger subnet (shorter prefix)"
                onClick={() => step(-1)}
                disabled={prefix <= 0}
              >
                <Minus size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-small"
                aria-label="Smaller subnet (longer prefix)"
                onClick={() => step(1)}
                disabled={prefix >= maxPrefix}
              >
                <Plus size={20} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </Section>

      {!q.trim() && (
        <EmptyState
          icon={<Network size={40} aria-hidden="true" />}
          title="Subnet calculator"
          text="Enter an address with a prefix, mask or wildcard. Works offline."
          sample={SAMPLE}
          onSample={() => setQ(SAMPLE)}
        />
      )}
      {q.trim() && !parsed && (
        <p class="section-footer" role="alert">
          That isn't an IPv4/IPv6 address with an optional /prefix, mask or wildcard.
        </p>
      )}

      {result && (
        <>
          <Section
            header="Result"
            footer={
              result.family === 4
                ? result.note
                : 'IPv6 has no broadcast address; every address in the range is assignable.'
            }
          >
            {pairs.map(([label, value]) => (
              <ResultRow key={label} label={label} value={value} mono={label !== 'Address type'} />
            ))}
          </Section>
          <Section header="Is this IP in the subnet?">
            <InputRow
              label="IP to check"
              value={check}
              onInput={setCheck}
              inputMode={result.family === 4 ? 'decimal' : 'text'}
              placeholder={result.family === 4 ? result.firstUsable : result.first}
            />
            {inside !== null && (
              <div class="row">
                <StatusPill
                  status={inside ? 'ok' : 'fail'}
                  label={inside ? 'Inside' : 'Outside'}
                  fix={
                    inside
                      ? `${check.trim()} is in ${result.cidr}`
                      : `${check.trim()} is not in ${result.cidr}`
                  }
                />
              </div>
            )}
            {check.trim() && inside === null && (
              <p class="section-footer" style={{ margin: '0 16px 12px' }}>
                Not a valid IPv{result.family} address.
              </p>
            )}
          </Section>
        </>
      )}
    </ToolScreen>
  );
}
