import { useEffect, useState } from 'preact/hooks';
import {
  Archive,
  ArchiveRestore,
  Copy,
  Pause,
  Pencil,
  Play,
  Plus,
  Timer as TimerIcon,
  Trash,
} from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { recordResult } from '../../app/state';
import { copyText } from '../../app/clipboard';
import { toast } from '../../app/toast';
import type { ExportDoc } from '../../lib/export';
import { db, getSetting, setSetting, type TicketTimer } from '../../lib/storage';
import {
  BottomSheet,
  EmptyState,
  ExportButton,
  InputRow,
  ResultRow,
  Row,
  Section,
  SegmentedControl,
} from '../../ui';
import { useLive } from '../../app/useLive';
import {
  dateKey,
  daySummary,
  elapsed,
  formatClock,
  formatHm,
  formatHours,
  fromLocalInput,
  isRunning,
  sortSegments,
  startTimer,
  stopTimer,
  summaryText,
  toLocalInput,
  validateSegments,
  type Rounding,
  type Segment,
} from './logic';
import './style.css';

const ROUNDING_KEY = 'timer.rounding';

function readRounding(): Rounding {
  const v = Number(getSetting(ROUNDING_KEY));
  return v === 6 || v === 15 ? v : 0;
}

/** Re-render every second while a timer runs and the page is visible. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    let id: number | undefined;
    const run = () => {
      window.clearInterval(id);
      setNow(Date.now());
      if (!document.hidden) id = window.setInterval(() => setNow(Date.now()), 1000);
    };
    run();
    document.addEventListener('visibilitychange', run);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', run);
    };
  }, [active]);
  return now;
}

async function toggle(t: TicketTimer) {
  const now = Date.now();
  const running = isRunning(t);
  await db.timers.update(t.id!, {
    segments: running ? stopTimer(t.segments, now) : startTimer(t.segments, now),
  });
  if (!running)
    void recordResult({
      toolId: 'timer',
      title: `Timer #${t.ticket}`,
      summary: t.notes || 'Ticket timer',
      href: `#/timer?ticket=${encodeURIComponent(t.ticket)}`,
    });
}

function TimerRow({ t, now, onEdit }: { t: TicketTimer; now: number; onEdit: () => void }) {
  const running = isRunning(t);
  const total = elapsed(t.segments, now);
  return (
    <div class={`row timer-row${running ? ' running' : ''}`}>
      <button
        type="button"
        class="timer-main"
        aria-label={`Ticket ${t.ticket}, ${running ? 'running' : 'stopped'}, ${formatHm(total)}${t.notes ? `, ${t.notes}` : ''}. Tap to copy.`}
        onClick={() =>
          void copyText(`#${t.ticket} ${formatHours(total)} h${t.notes ? ` ${t.notes}` : ''}`)
        }
      >
        <span class="mono t-headline">#{t.ticket}</span>
        {t.notes && <span class="t-footnote muted timer-notes">{t.notes}</span>}
        <span class="mono timer-clock" aria-hidden="true">
          {formatClock(total)}
        </span>
      </button>
      <button
        type="button"
        class="icon-btn"
        aria-label={`Edit ticket ${t.ticket}`}
        onClick={onEdit}
      >
        <Pencil size={20} aria-hidden="true" />
      </button>
      <button
        type="button"
        class={`btn btn-small ${running ? 'btn-secondary' : 'btn-primary'} timer-toggle`}
        aria-label={`${running ? 'Stop' : 'Resume'} ticket ${t.ticket}`}
        onClick={() => void toggle(t)}
      >
        {running ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        {running ? 'Stop' : 'Start'}
      </button>
    </div>
  );
}

function EditTimer({ t, onClose }: { t: TicketTimer; onClose: () => void }) {
  const [ticket, setTicket] = useState(t.ticket);
  const [notes, setNotes] = useState(t.notes);
  const [segs, setSegs] = useState<{ start: string; end: string }[]>(
    t.segments.map((s) => ({
      start: toLocalInput(s.start),
      end: s.end === undefined ? '' : toLocalInput(s.end),
    })),
  );
  const [error, setError] = useState('');

  const parsed = (): Segment[] | string => {
    const out: Segment[] = [];
    for (const s of segs) {
      const start = fromLocalInput(s.start);
      if (start === null) return 'Every segment needs a start time.';
      const end = s.end ? fromLocalInput(s.end) : undefined;
      if (end === null) return 'An end time is invalid.';
      out.push(end === undefined ? { start } : { start, end });
    }
    return sortSegments(out);
  };

  const save = async () => {
    const p = parsed();
    if (typeof p === 'string') return setError(p);
    const orig = t.segments;
    // Preserve exact original timestamps for segments whose minute value is unchanged.
    const merged = p.map((s) => {
      const o = orig.find(
        (x) =>
          toLocalInput(x.start) === toLocalInput(s.start) &&
          (x.end === undefined) === (s.end === undefined) &&
          (s.end === undefined || toLocalInput(x.end!) === toLocalInput(s.end)),
      );
      return o ? { ...o } : s;
    });
    const problem = validateSegments(merged, Date.now());
    if (problem) return setError(problem);
    if (!ticket.trim()) return setError('Enter a ticket number.');
    await db.timers.update(t.id!, { ticket: ticket.trim(), notes: notes.trim(), segments: merged });
    onClose();
    toast('Saved');
  };

  const archive = async () => {
    await db.timers.update(t.id!, {
      archived: !t.archived,
      segments: stopTimer(t.segments, Date.now()),
    });
    onClose();
    toast(t.archived ? 'Restored' : 'Archived (still counted in daily summaries)', 3000);
  };

  const remove = async () => {
    if (!confirm(`Delete the timer for ticket ${t.ticket} and all its time? This can't be undone.`))
      return;
    await db.timers.delete(t.id!);
    onClose();
    toast('Timer deleted');
  };

  return (
    <>
      <div class="timer-sheet-top">
        <button type="button" class="btn btn-secondary btn-small" onClick={() => void archive()}>
          {t.archived ? (
            <ArchiveRestore size={18} aria-hidden="true" />
          ) : (
            <Archive size={18} aria-hidden="true" />
          )}
          {t.archived ? 'Restore' : 'Archive'}
        </button>
        <button type="button" class="btn btn-destructive btn-small" onClick={() => void remove()}>
          <Trash size={18} aria-hidden="true" />
          Delete
        </button>
      </div>
      <Section>
        <InputRow
          label="Ticket"
          value={ticket}
          onInput={setTicket}
          inputMode="numeric"
          paste={false}
          id="timer-edit-ticket"
        />
        <InputRow
          label="Notes"
          value={notes}
          onInput={setNotes}
          paste={false}
          multiline
          id="timer-edit-notes"
        />
      </Section>
      <Section
        header="Segments"
        footer="Leave the last end empty to keep it running. Times are local."
      >
        {segs.map((s, i) => (
          <div class="timer-seg" key={i}>
            <label>
              <span class="t-footnote muted">Start</span>
              <input
                class="input mono"
                type="datetime-local"
                value={s.start}
                onInput={(e) => {
                  const v = (e.currentTarget as HTMLInputElement).value;
                  setSegs((x) => x.map((y, j) => (j === i ? { ...y, start: v } : y)));
                }}
              />
            </label>
            <label>
              <span class="t-footnote muted">End</span>
              <input
                class="input mono"
                type="datetime-local"
                value={s.end}
                onInput={(e) => {
                  const v = (e.currentTarget as HTMLInputElement).value;
                  setSegs((x) => x.map((y, j) => (j === i ? { ...y, end: v } : y)));
                }}
              />
            </label>
            <button
              type="button"
              class="icon-btn"
              aria-label={`Delete segment ${i + 1}`}
              onClick={() => setSegs((x) => x.filter((_, j) => j !== i))}
            >
              <Trash size={20} aria-hidden="true" />
            </button>
          </div>
        ))}
        <Row
          icon={<Plus size={20} aria-hidden="true" />}
          label="Add a segment"
          onClick={() => {
            const end = Date.now();
            setSegs((x) => [
              ...x,
              { start: toLocalInput(end - 15 * 60_000), end: toLocalInput(end) },
            ]);
          }}
        />
      </Section>
      {error && (
        <p class="section-footer timer-error" role="alert">
          {error}
        </p>
      )}
      <div class="pad">
        <button type="button" class="btn btn-primary btn-block" onClick={() => void save()}>
          Save changes
        </button>
      </div>
    </>
  );
}

export default function TimerView() {
  const timers = useLive(() => db.timers.toArray(), [], null as TicketTimer[] | null);
  const [ticket, setTicket] = useParam('ticket');
  const [notes, setNotes] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [day, setDay] = useState(dateKey(Date.now()));
  const [rounding, setRoundingState] = useState<Rounding>(readRounding);
  const anyRunning = !!timers?.some(isRunning);
  const now = useNow(anyRunning);

  const list = timers ?? [];
  const active = list
    .filter((t) => !t.archived)
    .sort((a, b) => Number(isRunning(b)) - Number(isRunning(a)) || b.created - a.created);
  const archived = list.filter((t) => t.archived).sort((a, b) => b.created - a.created);
  const editingTimer = list.find((t) => t.id === editing) ?? null;

  const rows = daySummary(list, day, rounding, now);
  const text = summaryText(day, rows, rounding);

  const start = async () => {
    const tk = ticket.trim().replace(/^#/, '');
    if (!tk) {
      toast('Enter a ticket number');
      document.getElementById('in-ticket')?.focus();
      return;
    }
    const t = Date.now();
    const existing = list.find((x) => !x.archived && x.ticket === tk);
    if (existing) {
      if (!isRunning(existing)) await toggle(existing);
      if (notes.trim() && !existing.notes)
        await db.timers.update(existing.id!, { notes: notes.trim() });
      toast(`Resumed #${tk}`);
    } else {
      await db.timers.add({
        ticket: tk,
        notes: notes.trim(),
        segments: [{ start: t }],
        created: t,
      });
      void recordResult({
        toolId: 'timer',
        title: `Timer #${tk}`,
        summary: notes.trim() || 'Ticket timer',
        href: `#/timer?ticket=${encodeURIComponent(tk)}`,
      });
      toast(`Started #${tk}`);
    }
    setTicket('');
    setNotes('');
  };

  const doc = (): ExportDoc | null =>
    rows.length ? { title: `Time for ${day}`, results: text } : null;

  return (
    <ToolScreen
      id="timer"
      actionBar={
        <>
          <ExportButton doc={doc} label="Copy day" />
          <button type="button" class="btn btn-primary" onClick={() => void start()}>
            <Play size={18} aria-hidden="true" />
            Start
          </button>
        </>
      }
    >
      <Section header="New timer">
        <InputRow
          label="Ticket"
          id="in-ticket"
          value={ticket}
          onInput={setTicket}
          inputMode="numeric"
          placeholder="12345"
          enterKeyHint="go"
          onEnter={() => void start()}
        />
        <InputRow
          label="Notes (optional)"
          id="in-timer-notes"
          value={notes}
          onInput={setNotes}
          paste={false}
          placeholder="What you're working on"
          enterKeyHint="go"
          onEnter={() => void start()}
        />
      </Section>

      {timers && active.length === 0 && (
        <EmptyState
          icon={<TimerIcon size={40} aria-hidden="true" />}
          title="No timers running"
          text="Start one per ticket. Times are saved as timestamps, so they stay right even if iOS closes the app."
          sample="12345"
          onSample={() => setTicket('12345')}
        />
      )}

      {active.length > 0 && (
        <Section header="Timers" footer="Tap a timer to copy its time; the pencil edits segments.">
          {active.map((t) => (
            <TimerRow key={t.id} t={t} now={now} onEdit={() => setEditing(t.id!)} />
          ))}
        </Section>
      )}

      <Section header="Daily summary">
        <div class="input-row">
          <label class="input-label" for="timer-day">
            Date
          </label>
          <input
            id="timer-day"
            class="input"
            type="date"
            value={day}
            onInput={(e) => {
              const v = (e.currentTarget as HTMLInputElement).value;
              if (v) setDay(v);
            }}
          />
        </div>
        <div class="pad">
          <SegmentedControl<'0' | '6' | '15'>
            label="Rounding"
            options={[
              { value: '0', label: 'Exact' },
              { value: '6', label: '6 min' },
              { value: '15', label: '15 min' },
            ]}
            value={String(rounding) as '0' | '6' | '15'}
            onChange={(v) => {
              const r = Number(v) as Rounding;
              setRoundingState(r);
              setSetting(ROUNDING_KEY, String(r));
            }}
          />
        </div>
        {rows.length === 0 ? (
          <Row label="No time recorded on this day" />
        ) : (
          <>
            {rows.map((r) => (
              <ResultRow
                key={r.ticket}
                label={`#${r.ticket} · exact ${formatHm(r.exact)}${r.notes ? ` · ${r.notes}` : ''}`}
                value={`${formatHours(r.rounded)} h`}
              />
            ))}
            <ResultRow
              label={`Total${rounding ? ` (rounded up to ${rounding} min per ticket)` : ''}`}
              value={`${formatHours(rows.reduce((n, r) => n + r.rounded, 0))} h`}
            />
            <Row
              icon={<Copy size={20} aria-hidden="true" />}
              label="Copy summary as text"
              detail="For time entry"
              onClick={() => void copyText(text)}
            />
          </>
        )}
      </Section>

      {archived.length > 0 && (
        <Section header={`Archived (${archived.length})`}>
          {archived.map((t) => (
            <Row
              key={t.id}
              icon={<Archive size={20} aria-hidden="true" />}
              label={<span class="mono">#{t.ticket}</span>}
              detail={`${formatHm(elapsed(t.segments, now))}${t.notes ? ` · ${t.notes}` : ''}`}
              onClick={() => setEditing(t.id!)}
              ariaLabel={`Archived ticket ${t.ticket}, edit or restore`}
            />
          ))}
        </Section>
      )}

      <BottomSheet
        open={!!editingTimer}
        onClose={() => setEditing(null)}
        title={editingTimer ? `Ticket #${editingTimer.ticket}` : 'Timer'}
      >
        {editingTimer && (
          <EditTimer key={editingTimer.id} t={editingTimer} onClose={() => setEditing(null)} />
        )}
      </BottomSheet>
    </ToolScreen>
  );
}
