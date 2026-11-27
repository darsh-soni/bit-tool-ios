import { useEffect, useRef, useState } from 'preact/hooks';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  CircleX,
  ExternalLink,
  Plus,
  RefreshCw,
  Wrench,
} from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { recordResult } from '../../app/state';
import { toast } from '../../app/toast';
import { useLive } from '../../app/useLive';
import { FetchError, fetchJson } from '../../lib/fetcher';
import { db, type StatusVendor } from '../../lib/storage';
import {
  BottomSheet,
  EmptyState,
  ExportButton,
  InputRow,
  LookupError,
  SegmentedControl,
  StatusPill,
  useCopied,
} from '../../ui';
import {
  ago,
  boardCounts,
  boardDoc,
  cleanVendor,
  firstLine,
  hostOf,
  humanise,
  indicatorLabel,
  indicatorStatus,
  moveItem,
  parseSummary,
  summaryUrl,
  validateVendor,
  type VendorDraft,
  type VendorResult,
} from './logic';
import { addVendor, ensureVendorsSeeded, reorderVendors, restoreDefaultVendors } from './store';
import './style.css';

type Editing = { id?: number; draft: VendorDraft } | null;

const when = (t: number) =>
  new Date(t).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' });

async function check(v: StatusVendor, signal: AbortSignal): Promise<VendorResult> {
  try {
    const r = await fetchJson<unknown>(`${v.name} status`, summaryUrl(v.url), { signal });
    return { state: 'ok', summary: parseSummary(r.data), ms: r.ms, at: Date.now() };
  } catch (e) {
    return { state: 'error', message: e instanceof Error ? e.message : String(e), at: Date.now() };
  }
}

export default function StatusView() {
  const vendors = useLive(
    () => db.statusVendors.orderBy('order').toArray(),
    [],
    null as StatusVendor[] | null,
  );
  const [results, setResults] = useState(new Map<number, VendorResult>());
  const [offline, setOffline] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [now, setNow] = useState(Date.now());
  const ctrl = useRef<AbortController | null>(null);
  const started = useRef(false);

  useEffect(() => {
    ensureVendorsSeeded().catch((e: unknown) => toast(`Couldn't load vendors: ${String(e)}`, 4000));
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearInterval(t);
      ctrl.current?.abort();
    };
  }, []);

  const refresh = async (only?: StatusVendor[]) => {
    const list = (only ?? vendors ?? []).filter((v) => v.kind === 'statuspage');
    if (!list.length) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOffline(true);
      return;
    }
    setOffline(false);
    if (!only) {
      ctrl.current?.abort();
      ctrl.current = new AbortController();
    }
    const signal = (ctrl.current ??= new AbortController()).signal;
    setResults((m) => {
      const next = new Map(m);
      for (const v of list) next.set(v.id!, { state: 'loading' });
      return next;
    });
    const done = await Promise.all(
      list.map(async (v) => {
        const r = await check(v, signal);
        if (!signal.aborted) setResults((m) => new Map(m).set(v.id!, r));
        return r;
      }),
    );
    setNow(Date.now());
    if (!only && !signal.aborted) {
      const c = boardCounts(done);
      void recordResult({
        toolId: 'status',
        title: 'Vendor status',
        summary: `${c.ok} OK · ${c.issues} with issues${c.errors ? ` · ${c.errors} unreachable` : ''}`,
        href: '#/status',
      });
    }
  };

  // Check once when the vendor list first loads.
  useEffect(() => {
    if (vendors && !started.current) {
      started.current = true;
      void refresh();
    }
  }, [vendors]);

  const list = vendors ?? [];
  const checking = [...results.values()].some((r) => r.state === 'loading');
  const lastAt = Math.max(
    0,
    ...[...results.values()].map((r) => (r.state === 'loading' ? 0 : r.at)),
  );

  const move = (i: number, d: number) => {
    const next = moveItem(list, i, i + d);
    void reorderVendors(next.map((v) => v.id!));
  };

  const restore = async () => {
    const n = await restoreDefaultVendors();
    toast(n ? `Restored ${n} vendor${n === 1 ? '' : 's'}` : 'All default vendors are here');
  };

  return (
    <ToolScreen
      id="status"
      actions={
        list.length > 0 ? (
          <button
            type="button"
            class="btn btn-plain btn-small"
            aria-pressed={editMode}
            onClick={() => setEditMode(!editMode)}
          >
            {editMode ? 'Done' : 'Edit'}
          </button>
        ) : undefined
      }
      actionBar={
        <>
          <ExportButton doc={() => (list.length ? boardDoc(list, results, Date.now()) : null)} />
          {editMode ? (
            <button
              type="button"
              class="btn btn-primary"
              onClick={() => setEditing({ draft: { name: '', url: '', kind: 'statuspage' } })}
            >
              <Plus size={18} aria-hidden="true" />
              Add vendor
            </button>
          ) : (
            <button
              type="button"
              class="btn btn-primary"
              disabled={checking}
              onClick={() => void refresh()}
            >
              <RefreshCw size={18} aria-hidden="true" class={checking ? 'status-spin' : ''} />
              {checking ? 'Checking…' : 'Refresh all'}
            </button>
          )}
        </>
      }
    >
      {offline && (
        <LookupError
          error={
            new FetchError(
              'offline',
              'Status pages',
              "You're offline, so status pages can't be checked.",
            )
          }
          onRetry={() => void refresh()}
        />
      )}

      {vendors?.length === 0 && (
        <EmptyState
          icon={<Activity size={44} aria-hidden="true" />}
          title="No vendors"
          text="Add the public status pages of the services you rely on."
          sample="the default vendors"
          onSample={() => void restore()}
        />
      )}

      {list.length > 0 && (
        <p class="section-footer status-meta" aria-live="polite">
          {checking
            ? 'Checking status pages…'
            : lastAt
              ? `Last checked ${ago(lastAt, now)} (${new Date(lastAt).toLocaleTimeString('en-CA', { timeStyle: 'short' })})`
              : 'Not checked yet'}
        </p>
      )}

      <div class="status-list">
        {list.map((v, i) =>
          editMode ? (
            <div key={v.id} class="group status-edit">
              <div class="row status-edit-row">
                <button
                  type="button"
                  class="status-edit-main"
                  aria-label={`Edit ${v.name}`}
                  onClick={() =>
                    setEditing({ id: v.id, draft: { name: v.name, url: v.url, kind: v.kind } })
                  }
                >
                  <span class="row-main">
                    <span>{v.name}</span>
                    <span class="t-footnote muted mono">
                      {hostOf(v.url)} · {v.kind === 'statuspage' ? 'Statuspage' : 'Link'}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={`Move ${v.name} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ChevronUp size={22} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={`Move ${v.name} down`}
                  disabled={i === list.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ChevronDown size={22} aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <VendorCard
              key={v.id}
              v={v}
              r={results.get(v.id!)}
              now={now}
              onRetry={() => void refresh([v])}
            />
          ),
        )}
      </div>

      {editMode && (
        <div class="pad">
          <button type="button" class="btn btn-plain btn-small" onClick={() => void restore()}>
            Restore default vendors
          </button>
        </div>
      )}

      <p class="section-footer">
        Statuspage vendors are read live from their public summary. Microsoft 365 service health for
        a tenant needs an admin sign-in, so it opens as a link (admin center → Health).
      </p>

      <VendorEditor editing={editing} onClose={() => setEditing(null)} />
    </ToolScreen>
  );
}

function VendorCard({
  v,
  r,
  now,
  onRetry,
}: {
  v: StatusVendor;
  r?: VendorResult;
  now: number;
  onRetry: () => void;
}) {
  const [copied, copy] = useCopied();
  const head = (pill: preact.ComponentChildren, detail?: string) => (
    <div class="status-head">
      <div class="status-title">
        <span class="t-headline">{v.name}</span>
        {pill}
      </div>
      {detail && <div class="t-subhead">{detail}</div>}
    </div>
  );

  if (v.kind === 'link')
    return (
      <div class="group status-card">
        <a
          class="row"
          href={v.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${v.name} status, opens ${hostOf(v.url)} in a new tab`}
        >
          <span class="row-main">
            <span class="t-headline">{v.name}</span>
            <span class="t-footnote muted mono">{hostOf(v.url)}</span>
          </span>
          <span class="t-footnote muted">Open</span>
          <ExternalLink size={18} class="muted" aria-hidden="true" />
        </a>
      </div>
    );

  const footer = (
    <div class="status-foot t-footnote muted">
      <a href={v.url} target="_blank" rel="noopener noreferrer">
        {hostOf(v.url)}
      </a>
      {r?.state === 'ok' && (
        <span>
          {' '}
          · {r.ms} ms · checked {ago(r.at, now)}
        </span>
      )}
      {r?.state === 'error' && <span> · tried {ago(r.at, now)}</span>}
    </div>
  );

  if (!r || r.state === 'loading')
    return (
      <div class="group status-card" aria-busy="true">
        {head(<span class="spinner" aria-label="Checking" />)}
        {footer}
      </div>
    );

  if (r.state === 'error')
    return (
      <div class="group status-card">
        {head(
          <span class="pill pill-info status-err-pill">
            <CircleX size={14} aria-hidden="true" />
            Unknown
          </span>,
        )}
        <div class="status-body t-subhead status-err" role="alert">
          {r.message}
        </div>
        <div class="status-body">
          <button type="button" class="btn btn-secondary btn-small" onClick={onRetry}>
            <RefreshCw size={16} aria-hidden="true" /> Try again
          </button>{' '}
          <a class="btn btn-plain btn-small" href={v.url} target="_blank" rel="noopener noreferrer">
            Open page
          </a>
        </div>
        {footer}
      </div>
    );

  const s = r.summary;
  return (
    <div class="group status-card">
      <button
        type="button"
        class={`status-copy${copied ? ' copied' : ''}`}
        aria-label={`${v.name}: ${indicatorLabel(s.indicator)}, ${s.description}. Tap to copy.`}
        onClick={() => void copy(`${v.name}: ${s.description}`)}
      >
        {head(
          <StatusPill status={indicatorStatus(s.indicator)} label={indicatorLabel(s.indicator)} />,
          s.description,
        )}
      </button>
      {s.incidents.map((i, k) => (
        <div key={`i${k}`} class="status-body status-item">
          <div class="t-subhead">
            <strong>{i.name}</strong>{' '}
            <span class="muted">
              · {humanise(i.status)}
              {i.impact && i.impact !== 'none' ? ` · ${humanise(i.impact)} impact` : ''}
            </span>
          </div>
          {i.latest && (
            <div class="t-footnote">
              {i.latest.at ? <span class="muted">{when(i.latest.at)}: </span> : null}
              {firstLine(i.latest.body, 280)}
            </div>
          )}
          {i.url && (
            <a class="t-footnote" href={i.url} target="_blank" rel="noopener noreferrer">
              Incident details
            </a>
          )}
        </div>
      ))}
      {s.maintenance.map((m, k) => (
        <div key={`m${k}`} class="status-body status-item">
          <div class="t-subhead">
            <Wrench size={14} aria-hidden="true" /> <strong>{m.name}</strong>{' '}
            <span class="muted">· {humanise(m.status)}</span>
          </div>
          {(m.from || m.until) && (
            <div class="t-footnote muted">
              {m.from ? when(m.from) : ''}
              {m.until ? ` → ${when(m.until)}` : ''}
            </div>
          )}
        </div>
      ))}
      {s.degraded.length > 0 && (
        <div class="status-body t-footnote">
          <span class="muted">Affected: </span>
          {s.degraded
            .slice(0, 6)
            .map((c) => `${c.name} (${humanise(c.status).toLowerCase()})`)
            .join(', ')}
          {s.degraded.length > 6 ? ` and ${s.degraded.length - 6} more` : ''}
        </div>
      )}
      {footer}
    </div>
  );
}

function VendorEditor({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const isNew = editing?.id === undefined;
  return (
    <BottomSheet open={!!editing} onClose={onClose} title={isNew ? 'Add vendor' : 'Edit vendor'}>
      {editing && <VendorForm key={editing.id ?? 'new'} editing={editing} onClose={onClose} />}
    </BottomSheet>
  );
}

function VendorForm({ editing, onClose }: { editing: NonNullable<Editing>; onClose: () => void }) {
  const [d, setD] = useState<VendorDraft>(editing.draft);
  const [tried, setTried] = useState(false);
  const errs = validateVendor(d);
  const isNew = editing.id === undefined;

  const save = async () => {
    setTried(true);
    if (errs.name || errs.url) return;
    const v = cleanVendor(d);
    if (isNew) await addVendor(v);
    else await db.statusVendors.update(editing.id!, v);
    toast(isNew ? 'Vendor added' : 'Vendor saved');
    onClose();
  };

  const remove = async () => {
    if (!editing.id || !confirm(`Remove “${d.name || 'this vendor'}” from the board?`)) return;
    await db.statusVendors.delete(editing.id);
    toast('Vendor removed');
    onClose();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {!isNew && (
        <div class="status-sheet-top">
          <button type="button" class="btn btn-destructive btn-small" onClick={() => void remove()}>
            Remove vendor
          </button>
        </div>
      )}
      <div class="group status-sheet-group">
        <InputRow
          id="status-name"
          label="Name"
          value={d.name}
          onInput={(name) => setD({ ...d, name })}
          placeholder="Example SaaS"
          paste={false}
          enterKeyHint="next"
        />
        <InputRow
          id="status-url"
          label="Status page address"
          type="url"
          inputMode="url"
          value={d.url}
          onInput={(url) => setD({ ...d, url })}
          placeholder="https://status.example.com"
          enterKeyHint="done"
          onEnter={() => void save()}
        />
      </div>
      <div class="pad">
        <SegmentedControl<VendorDraft['kind']>
          label="Type"
          options={[
            { value: 'statuspage', label: 'Statuspage' },
            { value: 'link', label: 'Link only' },
          ]}
          value={d.kind}
          onChange={(kind) => setD({ ...d, kind })}
        />
      </div>
      <p class="section-footer">
        {d.kind === 'statuspage'
          ? 'Reads /api/v2/summary.json from the page. Works for Atlassian Statuspage sites that allow browser requests; if it fails, switch to Link only.'
          : 'Shown as a link that opens the page.'}
      </p>
      {tried && (errs.name || errs.url) && (
        <p class="section-footer status-err" role="alert">
          {errs.name ?? errs.url}
        </p>
      )}
      <div class="pad">
        <button type="submit" class="btn btn-primary btn-block">
          {isNew ? 'Add vendor' : 'Save'}
        </button>
      </div>
    </form>
  );
}
