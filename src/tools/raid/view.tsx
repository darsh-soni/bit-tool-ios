import { useEffect } from 'preact/hooks';
import { HardDrive, Minus, Plus } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import type { ExportDoc, Pairs } from '../../lib/export';
import { EmptyState, ExportButton, InputRow, ResultRow, Row, Section, StatusPill } from '../../ui';
import {
  LEVELS,
  calc,
  fmtTB,
  fmtTiB,
  levelName,
  minDisks,
  parseSize,
  usesGroups,
  validate,
  type Level,
} from './logic';
import './style.css';

const SIZES = ['1.92', '4', '8', '12', '16', '20'];

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div class="row raid-stepper">
      <span class="row-main">
        <span class="row-label">{label}</span>
        <span class="mono t-title" aria-live="polite">
          {value}
        </span>
      </span>
      <button
        type="button"
        class="btn btn-secondary btn-small"
        aria-label={`Fewer ${label.toLowerCase()}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus size={20} aria-hidden="true" />
      </button>
      <button
        type="button"
        class="btn btn-secondary btn-small"
        aria-label={`More ${label.toLowerCase()}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
      >
        <Plus size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function RaidView() {
  const [l] = useParam('l');
  const [nParam] = useParam('n');
  const [s, setS] = useParam('s');
  const [gParam] = useParam('g');

  const level: Level = LEVELS.some((x) => x.value === l) ? (l as Level) : '5';
  const groups = Math.max(2, Math.min(16, Number(gParam) || 2));
  const disks = Math.max(1, Math.min(256, Math.floor(Number(nParam)) || 4));
  const sizeTB = parseSize(s);
  const input = { level, disks, sizeTB: sizeTB ?? 0, groups };
  const v = validate(input);
  const r = calc(input);

  useEffect(() => {
    if (!r) return;
    const t = setTimeout(() => {
      void recordResult({
        toolId: 'raid',
        title: `${levelName(level)}, ${disks} × ${fmtTB(input.sizeTB)}`,
        summary: `${fmtTB(r.usableTB)} usable (${fmtTiB(r.usableTiB)})`,
        href: `#/raid?l=${level}&n=${disks}&s=${encodeURIComponent(s)}${usesGroups(level) ? `&g=${groups}` : ''}`,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [level, disks, s, groups, !!r]);

  const pairs: Pairs = r
    ? [
        ['Usable', `${fmtTB(r.usableTB)} (${fmtTiB(r.usableTiB)})`],
        ['Raw', fmtTB(r.rawTB)],
        ['Efficiency', `${r.efficiency}%`],
        [
          'Fault tolerance',
          r.tolerates === r.toleratesBest
            ? `${r.tolerates} disk${r.tolerates === 1 ? '' : 's'}`
            : `${r.tolerates} guaranteed, up to ${r.toleratesBest} disks`,
        ],
      ]
    : [];

  const doc = (): ExportDoc | null =>
    r
      ? {
          title: `${levelName(level)} capacity`,
          inputs: [
            ['Level', levelName(level)],
            ['Disks', `${disks} × ${fmtTB(input.sizeTB)}`],
            ...(usesGroups(level) ? ([['Groups', String(groups)]] as Pairs) : []),
          ],
          results: [...pairs, ['Failures', r.faultText], ['Performance (approx.)', r.perfText]],
          notes: [
            'TB = 10^12 bytes (disk labels); TiB = 2^40 bytes (what Windows shows as "TB"). Filesystem overhead not included.',
            ...r.warnings,
          ].join(' '),
        }
      : null;

  return (
    <ToolScreen id="raid" actionBar={<ExportButton doc={doc} primary />}>
      <div class="pad">
        <div class="chips" role="group" aria-label="RAID level">
          {LEVELS.map((x) => (
            <button
              key={x.value}
              type="button"
              class="chip"
              aria-pressed={x.value === level}
              onClick={() => updateParams({ l: x.value })}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <Section>
        <Stepper
          label="Disks"
          value={disks}
          min={1}
          max={256}
          onChange={(n) => updateParams({ n: String(n) })}
        />
        {usesGroups(level) && (
          <Stepper
            label="Groups"
            value={groups}
            min={2}
            max={16}
            onChange={(n) => updateParams({ g: String(n) })}
          />
        )}
        <InputRow
          label="Disk size (TB, as on the label)"
          value={s}
          onInput={setS}
          placeholder="4 or 960GB"
          inputMode="decimal"
          paste={false}
          enterKeyHint="done"
        />
        <div class="chips pad raid-sizes" role="group" aria-label="Common disk sizes">
          {SIZES.map((x) => (
            <button
              key={x}
              type="button"
              class="chip"
              aria-pressed={s === x}
              onClick={() => setS(x)}
            >
              {x} TB
            </button>
          ))}
        </div>
      </Section>

      {!s.trim() && (
        <EmptyState
          icon={<HardDrive size={40} aria-hidden="true" />}
          title="RAID calculator"
          text="Pick a level, the number of disks and the size of one disk. Assumes identical disks. Works offline."
          sample="RAID 6, 6 × 8 TB"
          onSample={() => updateParams({ l: '6', n: '6', s: '8', g: undefined })}
        />
      )}
      {s.trim() && sizeTB === null && (
        <p class="section-footer" role="alert">
          Enter the disk size as a number of TB, e.g. 4, 1.92 or 960GB.
        </p>
      )}
      {sizeTB !== null && !v.ok && (
        <div class="card notice raid-card" role="alert">
          <StatusPill status="fail" label="Not valid" fix={v.error} />
        </div>
      )}

      {r && (
        <>
          <Section
            header={`${levelName(level)} · ${disks} × ${fmtTB(input.sizeTB)}`}
            footer="TB = 10¹² bytes as on disk labels; TiB = 2⁴⁰ bytes, what Windows calls “TB”. Filesystem overhead not included."
          >
            {pairs.map(([label, value]) => (
              <ResultRow
                key={label}
                label={label}
                value={value}
                mono={label !== 'Fault tolerance'}
              />
            ))}
          </Section>
          <Section header="If disks fail">
            <ResultRow label="Fault tolerance" value={r.faultText} mono={false} />
          </Section>
          <Section header="Performance (approximate)">
            <ResultRow label="Compared with one disk" value={r.perfText} mono={false} />
          </Section>
          {r.warnings.length > 0 && (
            <div class="card notice raid-card stack">
              {r.warnings.map((w) => (
                <StatusPill key={w} status="warn" label="Note" fix={w} />
              ))}
            </div>
          )}
        </>
      )}

      {sizeTB !== null && sizeTB > 0 && (
        <Section header={`All levels with ${disks} disks`} footer="Tap a level to use it.">
          {LEVELS.map((x) => {
            const g = usesGroups(x.value) ? groups : undefined;
            const o = calc({ level: x.value, disks, sizeTB, groups: g });
            return (
              <Row
                key={x.value}
                label={x.label}
                detail={
                  o
                    ? `survives ${o.tolerates}${o.toleratesBest > o.tolerates ? `–${o.toleratesBest}` : ''} · ${o.efficiency}%`
                    : `needs ${minDisks(x.value, g)}+ disks${x.value === '10' ? ' (even)' : ''}${g ? `, ${g} groups` : ''}`
                }
                trailing={<span class="mono">{o ? fmtTB(o.usableTB) : '—'}</span>}
                onClick={() => updateParams({ l: x.value })}
                ariaLabel={`${x.label}: ${o ? `${fmtTB(o.usableTB)} usable` : 'not possible with this many disks'}`}
              />
            );
          })}
        </Section>
      )}
    </ToolScreen>
  );
}
