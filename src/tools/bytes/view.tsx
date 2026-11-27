import { useEffect } from 'preact/hooks';
import { HardDrive } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import { Section, InputRow, ResultRow, SegmentedControl, EmptyState, ExportButton } from '../../ui';
import type { ExportDoc, Pairs } from '../../lib/export';
import {
  ALL_UNITS,
  DECIMAL_UNITS,
  aboutText,
  allUnits,
  driveExplain,
  fmt,
  formatHms,
  parseNumber,
  parseUnit,
  pretty,
  throughputMBps,
  toBytes,
  transferSeconds,
  type SpeedUnit,
  type Unit,
} from './logic';
import './style.css';

const SPEEDS: { value: SpeedUnit; label: string }[] = [
  { value: 'Mbps', label: 'Mbps' },
  { value: 'Gbps', label: 'Gbps' },
];

export default function BytesView() {
  const [size, setSize] = useParam('size');
  const [unitP] = useParam('unit');
  const [speed, setSpeed] = useParam('speed');
  const [sunitP] = useParam('sunit');
  const [effP] = useParam('eff');

  const unit: Unit = parseUnit(unitP) ?? 'GB';
  const sunit: SpeedUnit = sunitP === 'Gbps' ? 'Gbps' : sunitP === 'Kbps' ? 'Kbps' : 'Mbps';
  const effPct = /^\d+$/.test(effP) ? Math.min(100, Math.max(10, Number(effP))) : 80;

  const value = size.trim() ? parseNumber(size) : null;
  const bytes = value !== null ? toBytes(value, unit) : null;
  const sp = speed.trim() ? parseNumber(speed) : null;
  const secs =
    bytes !== null && sp !== null ? transferSeconds(bytes, sp, sunit, effPct / 100) : null;

  const unitRows: Pairs = bytes !== null ? allUnits(bytes).map(([u, v]) => [u, v]) : [];
  const transferRows: Pairs =
    secs !== null && sp !== null
      ? [
          ['Time', formatHms(secs)],
          ['In words', aboutText(secs)],
          ['Effective speed', `${fmt(throughputMBps(sp, sunit, effPct / 100))} MB/s`],
        ]
      : [];
  const isDecimal = DECIMAL_UNITS.includes(unit);
  const drive = value !== null && isDecimal ? driveExplain(value, unit) : null;

  useEffect(() => {
    if (bytes === null) return;
    const t = setTimeout(() => {
      void recordResult({
        toolId: 'bytes',
        title: `${size.trim()} ${unit}${sp !== null ? ` @ ${speed.trim()} ${sunit}` : ''}`,
        summary: secs !== null ? aboutText(secs) : pretty(bytes, !isDecimal),
        href: `#/bytes?size=${encodeURIComponent(size.trim())}&unit=${unit}${sp !== null ? `&speed=${encodeURIComponent(speed.trim())}&sunit=${sunit}` : ''}`,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [bytes, secs]);

  const doc = (): ExportDoc | null =>
    bytes === null
      ? null
      : {
          title: `Size: ${size.trim()} ${unit}`,
          inputs: [
            ['Size', `${size.trim()} ${unit}`],
            ...(sp !== null
              ? ([
                  ['Link speed', `${speed.trim()} ${sunit}`],
                  ['Efficiency', `${effPct}%`],
                ] as Pairs)
              : []),
          ],
          results: [...transferRows, ...unitRows],
        };

  return (
    <ToolScreen id="bytes" actionBar={<ExportButton doc={doc} primary />}>
      <Section>
        <InputRow
          label="Size"
          value={size}
          onInput={setSize}
          placeholder="50"
          inputMode="decimal"
          paste={false}
          enterKeyHint="done"
        />
        <div class="pad">
          <div class="chips" role="group" aria-label="Unit">
            {ALL_UNITS.map((u) => (
              <button
                key={u}
                type="button"
                class="chip"
                aria-pressed={u === unit}
                onClick={() => updateParams({ unit: u === 'GB' ? undefined : u })}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      </Section>

      {!size.trim() && (
        <EmptyState
          icon={<HardDrive size={40} aria-hidden="true" />}
          title="Sizes and transfer times"
          text="KB vs KiB, bits vs bytes, and how long a copy will take. Works offline."
          sample="50 GB over 100 Mbps"
          onSample={() =>
            updateParams({ size: '50', unit: undefined, speed: '100', sunit: undefined })
          }
        />
      )}
      {size.trim() && value === null && (
        <p class="section-footer" role="alert">
          Enter a positive number, like 50 or 1.5.
        </p>
      )}

      {bytes !== null && (
        <>
          <Section
            header="Transfer time"
            footer="Real copies rarely reach line rate: protocol overhead, disks and Wi-Fi usually leave 60–90%."
          >
            <InputRow
              label="Link speed"
              value={speed}
              onInput={setSpeed}
              placeholder="100"
              inputMode="decimal"
              paste={false}
              enterKeyHint="done"
            />
            <div class="pad">
              <SegmentedControl
                label="Speed unit"
                options={SPEEDS}
                value={sunit === 'Kbps' ? 'Mbps' : sunit}
                onChange={(v) => updateParams({ sunit: v === 'Mbps' ? undefined : v })}
              />
            </div>
            <div class="pad bytes-eff">
              <label for="bytes-eff" class="t-subhead">
                Efficiency
              </label>
              <input
                id="bytes-eff"
                type="range"
                min={10}
                max={100}
                step={5}
                value={effPct}
                onInput={(e) => {
                  const v = (e.currentTarget as HTMLInputElement).value;
                  updateParams({ eff: v === '80' ? undefined : v });
                }}
              />
              <output class="mono t-headline" for="bytes-eff">
                {effPct}%
              </output>
            </div>
            {speed.trim() && sp === null && (
              <p class="section-footer" role="alert" style={{ margin: '0 16px 12px' }}>
                Enter the link speed as a number, like 100.
              </p>
            )}
            {transferRows.map(([label, v]) => (
              <ResultRow key={label} label={label} value={v} mono={label !== 'In words'} />
            ))}
          </Section>

          <Section
            header="All units"
            footer="KB, MB, GB, TB are decimal (1000). KiB, MiB, GiB, TiB are binary (1024)."
          >
            {unitRows.map(([u, v]) => (
              <ResultRow key={u} label={u} value={v} />
            ))}
          </Section>

          <Section header={`Why a “1 TB” drive shows 931 GB`}>
            <div class="pad t-subhead">
              Drive makers count in decimal (1 TB = 1,000,000,000,000 bytes). Windows divides by
              1024 instead, so it shows 931 “GB”, which are really GiB.
              {drive && (
                <>
                  {' '}
                  Your {fmt(value!)} {unit} is {fmt(drive.bytes)} bytes, shown as{' '}
                  <span class="mono">{drive.shown}</span>. macOS and iOS count in decimal, so they
                  show the full {fmt(value!)} {unit}.
                </>
              )}
            </div>
          </Section>
        </>
      )}
    </ToolScreen>
  );
}
