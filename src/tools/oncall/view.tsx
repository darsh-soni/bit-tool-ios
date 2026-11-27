import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ChevronRight,
  Copy,
  List,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Siren,
  Trash,
} from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { copyText } from '../../app/clipboard';
import { useParam } from '../../app/params';
import { navigate } from '../../app/router';
import { recordResult } from '../../app/state';
import { toast } from '../../app/toast';
import { useLive } from '../../app/useLive';
import { db, getSetting, setSetting, type Incident } from '../../lib/storage';
import {
  BottomSheet,
  EmptyState,
  ExportButton,
  InputRow,
  ResultRow,
  Row,
  Section,
  SegmentedControl,
  StatusPill,
} from '../../ui';
import {
  RANGES,
  SEVERITIES,
  addEntry,
  closeIncident,
  durationMs,
  formatDuration,
  formatStamp,
  formatTime,
  handover,
  handoverDoc,
  handoverText,
  incidentDoc,
  isOpen,
  latestEntry,
  newIncident,
  reopenIncident,
  severityMeta,
  sortIncidents,
  type RangeHours,
  type Severity,
} from './logic';
import './style.css';

const RANGE_KEY = 'oncall.range';
const HOUR = 3_600_000;
const RECENT_CLOSED = 20;

/** Ticks every 30 s while visible so open durations stay current. */
function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 30_000);
    const vis = () => !document.hidden && setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  }, []);
  return now;
}

function SeverityPill({ s }: { s: Severity }) {
  const m = severityMeta(s);
  return <StatusPill status={m.status} label={m.label} />;
}

export default function OncallView() {
  const [id] = useParam('id');
  const n = Number(id);
  return id && Number.isInteger(n) && n > 0 ? <IncidentScreen key={n} id={n} /> : <ListScreen />;
}

// ---------- List + handover ----------

function ListScreen() {
  const all = useLive(() => db.incidents.toArray(), [], null as Incident[] | null);
  const now = useNow();
  const [creating, setCreating] = useState<{ title: string } | null>(null);
  const [range, setRange] = useState<RangeHours>(() => {
    const v = getSetting(RANGE_KEY);
    return RANGES.some((r) => r.value === v) ? (v as RangeHours) : '24';
  });

  const list = sortIncidents(all ?? []);
  const open = list.filter(isOpen);
  const closed = list.filter((i) => !isOpen(i)).slice(0, RECENT_CLOSED);
  const h = handover(all ?? [], now - Number(range) * HOUR, now);
  const text = handoverText(h);

  return (
    <ToolScreen
      id="oncall"
      actionBar={
        <>
          <ExportButton doc={() => handoverDoc(h)} label="Handover" />
          <button type="button" class="btn btn-primary" onClick={() => setCreating({ title: '' })}>
            <Plus size={18} aria-hidden="true" />
            New incident
          </button>
        </>
      }
    >
      {all?.length === 0 && (
        <EmptyState
          icon={<Siren size={44} aria-hidden="true" />}
          title="No incidents logged"
          text="Open an incident when you're paged, add timestamped notes as you work, then copy a handover for the next shift. Stored only on this phone."
          sample="“Site internet down”"
          onSample={() => setCreating({ title: 'Site internet down' })}
        />
      )}

      {open.length > 0 && (
        <Section header={`Open (${open.length})`}>
          {open.map((i) => (
            <IncidentRow key={i.id} i={i} now={now} />
          ))}
        </Section>
      )}

      {closed.length > 0 && (
        <Section header="Recently closed">
          {closed.map((i) => (
            <IncidentRow key={i.id} i={i} now={now} />
          ))}
        </Section>
      )}

      {all && all.length > 0 && (
        <Section
          header="Handover"
          footer="Open incidents with their latest entry, and incidents closed in the period. Times are local."
        >
          <div class="pad">
            <SegmentedControl<RangeHours>
              label="Handover period"
              options={RANGES.map((r) => ({ value: r.value, label: r.label }))}
              value={range}
              onChange={(v) => {
                setRange(v);
                setSetting(RANGE_KEY, v);
              }}
            />
          </div>
          <pre class="oncall-handover mono" aria-label="Handover summary">
            {text}
          </pre>
          <Row
            icon={<Copy size={20} aria-hidden="true" />}
            label="Copy handover"
            detail={`Last ${RANGES.find((r) => r.value === range)!.label}`}
            onClick={() => void copyText(text)}
          />
        </Section>
      )}

      <BottomSheet open={!!creating} onClose={() => setCreating(null)} title="New incident">
        {creating && (
          <IncidentForm
            initial={{ title: creating.title, severity: 'medium', client: '' }}
            submitLabel="Open incident"
            withFirstEntry
            onSubmit={async (d) => {
              const nid = await db.incidents.add(newIncident(d, Date.now()));
              void recordResult({
                toolId: 'oncall',
                title: d.title.trim() || 'Incident',
                summary: `${severityMeta(d.severity).label} incident${d.client.trim() ? ` · ${d.client.trim()}` : ''}`,
                href: `#/oncall?id=${nid}`,
              });
              setCreating(null);
              navigate('/oncall', { id: String(nid) });
            }}
          />
        )}
      </BottomSheet>
    </ToolScreen>
  );
}

function IncidentRow({ i, now }: { i: Incident; now: number }) {
  const last = latestEntry(i);
  const o = isOpen(i);
  return (
    <a class={`row oncall-row${o ? ' open' : ''} sev-${i.severity}`} href={`#/oncall?id=${i.id}`}>
      <span class="row-main">
        <span class="oncall-row-top">
          <span class="oncall-title">{i.title}</span>
          <SeverityPill s={i.severity} />
        </span>
        <span class="t-footnote muted">
          {i.client ? `${i.client} · ` : ''}
          {o
            ? `open ${formatDuration(durationMs(i, now))}`
            : `closed ${formatTime(i.closed!, now)} · ${formatDuration(durationMs(i, now))}`}
        </span>
        {last && (
          <span class="t-footnote oncall-last">
            <span class="mono muted">{formatTime(last.at, now)}</span> {last.text}
          </span>
        )}
      </span>
      <ChevronRight size={18} class="muted" aria-hidden="true" />
    </a>
  );
}

interface FormDraft {
  title: string;
  severity: Severity;
  client: string;
  firstEntry?: string;
}

function IncidentForm({
  initial,
  submitLabel,
  withFirstEntry,
  onSubmit,
}: {
  initial: FormDraft;
  submitLabel: string;
  withFirstEntry?: boolean;
  onSubmit: (d: FormDraft) => Promise<void>;
}) {
  const [d, setD] = useState<FormDraft>({ firstEntry: '', ...initial });
  const submit = () => {
    if (!d.title.trim()) {
      toast('Enter a title');
      document.getElementById('oncall-title')?.focus();
      return;
    }
    void onSubmit(d);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div class="group oncall-sheet-group">
        <InputRow
          id="oncall-title"
          label="What's happening"
          value={d.title}
          onInput={(title) => setD({ ...d, title })}
          placeholder="Site internet down"
          paste={false}
          enterKeyHint="next"
        />
        <InputRow
          id="oncall-client"
          label="Client (optional)"
          value={d.client}
          onInput={(client) => setD({ ...d, client })}
          placeholder="Example Co"
          paste={false}
          enterKeyHint="next"
        />
        {withFirstEntry && (
          <InputRow
            id="oncall-first"
            label="First note (optional)"
            value={d.firstEntry ?? ''}
            onInput={(firstEntry) => setD({ ...d, firstEntry })}
            placeholder="Paged by monitoring, user called in…"
            paste={false}
            enterKeyHint="done"
            onEnter={submit}
          />
        )}
      </div>
      <div class="pad">
        <SegmentedControl<Severity>
          label="Severity"
          options={SEVERITIES.map((s) => ({ value: s.value, label: s.label }))}
          value={d.severity}
          onChange={(severity) => setD({ ...d, severity })}
        />
      </div>
      <div class="pad">
        <button type="submit" class="btn btn-primary btn-block">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

// ---------- One incident ----------

function IncidentScreen({ id }: { id: number }) {
  const i = useLive(
    async () => (await db.incidents.get(id)) ?? null,
    [id],
    undefined as Incident | null | undefined,
  );
  if (i === undefined) return <ToolScreen id="oncall">{null}</ToolScreen>;
  if (i === null)
    return (
      <ToolScreen id="oncall">
        <EmptyState
          icon={<Siren size={44} aria-hidden="true" />}
          title="Incident not found"
          text="It may have been deleted on this phone."
        />
        <Section>
          <Row icon={<List size={20} aria-hidden="true" />} label="All incidents" href="#/oncall" />
        </Section>
      </ToolScreen>
    );
  return <IncidentDetail i={i} />;
}

function IncidentDetail({ i }: { i: Incident }) {
  const now = useNow();
  const [entry, setEntry] = useState('');
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const o = isOpen(i);

  const save = (next: Incident) => db.incidents.put(next);

  const add = async () => {
    if (!entry.trim()) {
      ref.current?.focus();
      toast('Type a note first');
      return;
    }
    await save(addEntry(i, entry, Date.now()));
    setEntry('');
    ref.current?.focus();
  };

  const toggle = async () => {
    const t = Date.now();
    if (o) {
      // A typed but unsent note becomes the closing note.
      await save(closeIncident(i, t, entry));
      setEntry('');
      toast(`Closed after ${formatDuration(t - i.opened)}`);
    } else {
      await save(reopenIncident(i, t));
      toast('Reopened');
    }
  };

  const remove = async () => {
    if (!confirm(`Delete “${i.title}” and its ${i.entries.length} entries? This can't be undone.`))
      return;
    await db.incidents.delete(i.id!);
    toast('Incident deleted');
    navigate('/oncall', undefined, { replace: true });
  };

  return (
    <ToolScreen
      id="oncall"
      actions={
        <>
          <button
            type="button"
            class="icon-btn"
            aria-label="Edit title, severity and client"
            onClick={() => setEditing(true)}
          >
            <Pencil size={22} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Delete this incident"
            onClick={() => void remove()}
          >
            <Trash size={22} aria-hidden="true" />
          </button>
        </>
      }
      actionBar={
        <>
          <ExportButton doc={() => incidentDoc(i, Date.now())} />
          <button type="button" class="btn btn-primary" onClick={() => void add()}>
            <Plus size={18} aria-hidden="true" />
            Add note
          </button>
        </>
      }
    >
      <Section>
        <Row icon={<List size={20} aria-hidden="true" />} label="All incidents" href="#/oncall" />
      </Section>

      <div class={`card oncall-head sev-${i.severity}`}>
        <div class="oncall-row-top">
          <h2 class="t-title oncall-h">{i.title}</h2>
          <SeverityPill s={i.severity} />
        </div>
        <div class="t-subhead muted">
          {i.client ? `${i.client} · ` : ''}
          Opened {formatTime(i.opened, now)}
        </div>
        <div class="oncall-state">
          <span class={`mono t-headline${o ? ' oncall-running' : ''}`}>
            {o ? 'Open' : 'Closed'} · {formatDuration(durationMs(i, now))}
          </span>
          <button
            type="button"
            class={`btn btn-small ${o ? 'btn-secondary' : 'btn-plain'}`}
            onClick={() => void toggle()}
          >
            {o ? <Lock size={16} aria-hidden="true" /> : <LockOpen size={16} aria-hidden="true" />}
            {o ? 'Close incident' : 'Reopen'}
          </button>
        </div>
      </div>

      <div class="input-row oncall-entry">
        <label class="input-label" for="oncall-entry">
          New note {o ? '' : '(incident is closed)'}
        </label>
        <textarea
          ref={ref}
          id="oncall-entry"
          class="input oncall-entry-input"
          value={entry}
          placeholder="Called ISP, ticket opened…"
          enterkeyhint="send"
          onInput={(e) => setEntry((e.currentTarget as HTMLTextAreaElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void add();
            }
          }}
        />
        <p class="t-footnote muted oncall-hint">
          Return adds the note with the current time.
          {o ? ' Text here when you close becomes the closing note.' : ''}
        </p>
      </div>

      <Section header={`Timeline (${i.entries.length})`} footer="Tap an entry to copy it.">
        {i.entries.length === 0 && <Row label="No notes yet" />}
        {[...i.entries].reverse().map((e, k) => (
          <ResultRow key={`${e.at}-${k}`} label={formatStamp(e.at)} value={e.text} mono={false} />
        ))}
      </Section>

      <BottomSheet open={editing} onClose={() => setEditing(false)} title="Edit incident">
        {editing && (
          <IncidentForm
            initial={{ title: i.title, severity: i.severity, client: i.client ?? '' }}
            submitLabel="Save"
            onSubmit={async (d) => {
              const next: Incident = { ...i, title: d.title.trim(), severity: d.severity };
              if (d.client.trim()) next.client = d.client.trim();
              else delete next.client;
              await save(next);
              setEditing(false);
              toast('Saved');
            }}
          />
        )}
      </BottomSheet>
    </ToolScreen>
  );
}
