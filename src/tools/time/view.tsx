import { useEffect } from 'preact/hooks';
import { Clock } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import {
  Section,
  InputRow,
  ResultRow,
  StatusPill,
  SegmentedControl,
  EmptyState,
  ExportButton,
} from '../../ui';
import type { ExportDoc, Pairs } from '../../lib/export';
import {
  TORONTO,
  formatDuration,
  formatInZone,
  isoWithOffset,
  parseDuration,
  parseTime,
  relative,
  type InputZone,
} from './logic';

const SAMPLE = '1700000000';
const ZONES: { value: InputZone; label: string }[] = [
  { value: 'toronto', label: 'Toronto' },
  { value: 'utc', label: 'UTC' },
];

function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function rowsFor(ms: number, now: number): Pairs {
  const dev = deviceZone();
  const rows: Pairs = [
    ['Unix seconds', String(Math.floor(ms / 1000))],
    ['Unix milliseconds', String(ms)],
    ['ISO 8601 (UTC)', new Date(ms).toISOString()],
    ['UTC', formatInZone(ms, 'UTC', ms % 1000 !== 0)],
    ['Toronto', formatInZone(ms, TORONTO)],
    ['ISO 8601 (Toronto)', isoWithOffset(ms, TORONTO)],
  ];
  if (dev !== TORONTO && dev !== 'UTC' && dev !== 'Etc/UTC')
    rows.push([`This device (${dev})`, formatInZone(ms, dev)]);
  rows.push(['Relative', relative(ms, now)]);
  return rows;
}

export default function TimeView() {
  const [q, setQ] = useParam('q');
  const [zoneP] = useParam('tz');
  const [add, setAdd] = useParam('add');
  const zone: InputZone = zoneP === 'utc' ? 'utc' : 'toronto';
  const parsed = q.trim() ? parseTime(q, zone) : null;
  const now = Date.now();
  const rows = parsed ? rowsFor(parsed.ms, now) : [];

  const delta = add.trim() ? parseDuration(add) : null;
  const shifted = parsed && delta !== null ? parsed.ms + delta : null;
  const shiftedRows: Pairs =
    shifted !== null && Math.abs(shifted) <= 8.64e15
      ? [
          ['Result (Toronto)', formatInZone(shifted, TORONTO)],
          ['Result (UTC)', formatInZone(shifted, 'UTC')],
          ['Result (Unix seconds)', String(Math.floor(shifted / 1000))],
        ]
      : [];

  useEffect(() => {
    if (!parsed) return;
    const t = setTimeout(() => {
      void recordResult({
        toolId: 'time',
        title: q.trim(),
        summary: formatInZone(parsed.ms, TORONTO),
        href: `#/time?q=${encodeURIComponent(q.trim())}${zone === 'utc' ? '&tz=utc' : ''}`,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [parsed?.ms]);

  const setNow = () => updateParams({ q: String(Math.floor(Date.now() / 1000)) });

  const doc = (): ExportDoc | null =>
    parsed
      ? {
          title: `Time: ${q.trim()}`,
          inputs: [
            ['Input', q.trim()],
            ['Read as', parsed.how],
            ...(shiftedRows.length ? ([['Add', formatDuration(delta!)]] as Pairs) : []),
          ],
          results: [...rows.filter(([k]) => k !== 'Relative'), ...shiftedRows],
        }
      : null;

  return (
    <ToolScreen
      id="time"
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" onClick={setNow}>
            <Clock size={18} aria-hidden="true" />
            Now
          </button>
          <ExportButton doc={doc} primary />
        </>
      }
    >
      <Section
        footer={
          parsed ? (
            parsed.how
          ) : (
            <>
              Unix time (10 digits = seconds, 13 = milliseconds), ISO 8601, or a date and time like
              2026-03-08 14:30.
            </>
          )
        }
      >
        <InputRow
          label="Time"
          value={q}
          onInput={setQ}
          placeholder="1700000000 or 2026-03-08 14:30"
          enterKeyHint="done"
        />
        <div class="pad">
          <span class="t-footnote muted" style={{ display: 'block', marginBottom: '6px' }}>
            A date/time without a zone is
          </span>
          <SegmentedControl
            label="Zone for times without one"
            options={ZONES}
            value={zone}
            onChange={(v) => updateParams({ tz: v === 'toronto' ? undefined : v })}
          />
        </div>
      </Section>

      {!q.trim() && (
        <EmptyState
          icon={<Clock size={40} aria-hidden="true" />}
          title="Convert a time"
          text="Unix ↔ ISO, Toronto ↔ UTC with daylight saving handled. Works offline."
          sample={SAMPLE}
          onSample={() => setQ(SAMPLE)}
        />
      )}
      {q.trim() && !parsed && (
        <p class="section-footer" role="alert">
          Couldn't read that as a Unix time or a date (YYYY-MM-DD, optional HH:MM:SS and zone).
        </p>
      )}

      {parsed && (
        <>
          {parsed.dst && (
            <div class="pad">
              <StatusPill
                status="warn"
                label={parsed.dst === 'gap' ? "Time doesn't exist" : 'Time happens twice'}
                fix={
                  parsed.dst === 'gap'
                    ? 'Clocks jump forward an hour on this day; read as the time after the jump.'
                    : 'Clocks go back an hour on this day; showing the first (daylight time) one.'
                }
              />
            </div>
          )}
          <Section header="Converted">
            {rows.map(([label, value]) => (
              <ResultRow key={label} label={label} value={value} mono={label !== 'Relative'} />
            ))}
          </Section>

          <Section
            header="Add or subtract"
            footer="Units: w, d, h, m (or min), s. Days are exact 24-hour days, so adding across a DST change moves the clock time by an hour."
          >
            <InputRow
              label="Duration"
              value={add}
              onInput={setAdd}
              placeholder="+2h 30m or -3d"
              paste={false}
              enterKeyHint="done"
            />
            {add.trim() && delta === null && (
              <p class="section-footer" role="alert" style={{ margin: '0 16px 12px' }}>
                Try something like +2h 30m, -3d or 1w 2d.
              </p>
            )}
            {shiftedRows.map(([label, value]) => (
              <ResultRow key={label} label={label} value={value} />
            ))}
          </Section>
        </>
      )}
    </ToolScreen>
  );
}
