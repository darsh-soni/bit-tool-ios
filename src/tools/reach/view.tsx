import { useEffect, useRef, useState } from 'preact/hooks';
import { CopyPlus, ExternalLink, Pencil, Play, Plus, Square } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { recordResult } from '../../app/state';
import { useLive } from '../../app/useLive';
import { toast } from '../../app/toast';
import { Section, InputRow, ResultRow, StatusPill, BottomSheet, ExportButton } from '../../ui';
import type { ExportDoc } from '../../lib/export';
import type { ReachList } from '../../lib/storage';
import {
  BUILT_IN_LISTS,
  CONCURRENCY,
  ProbeAborted,
  customListId,
  exportRows,
  parseHostList,
  probe,
  runPool,
  summarise,
  type ProbeResult,
} from './logic';
import { addList, deleteList, listCustom, updateList } from './store';
import './style.css';

interface Selected {
  id: string;
  name: string;
  hosts: string[];
  note?: string;
  source?: string;
  custom?: ReachList;
}

interface RunState {
  listId: string;
  hosts: string[];
  results: (ProbeResult | undefined)[];
  running: boolean;
}

type Editing = { id?: number; name: string; hosts: string } | null;

export default function ReachView() {
  const [listParam, setListParam] = useParam('list', 'm365');
  const custom = useLive(listCustom, [], [] as ReachList[]);
  const [run, setRun] = useState<RunState | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const all: Selected[] = [
    ...BUILT_IN_LISTS.map((l) => ({ ...l })),
    ...custom.map((c) => ({ id: customListId(c.id!), name: c.name, hosts: c.hosts, custom: c })),
  ];
  const selected = all.find((l) => l.id === listParam) ?? all[0]!;
  const current = run && run.listId === selected.id ? run : null;
  const running = !!current?.running;

  const start = () => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const hosts = [...selected.hosts];
    const listId = selected.id;
    const name = selected.name;
    setRun({ listId, hosts, results: hosts.map(() => undefined), running: true });
    void runPool(
      hosts,
      CONCURRENCY,
      (h) => probe(h, { signal: c.signal }),
      (r, i) => {
        if (c.signal.aborted) return;
        setRun((prev) => {
          if (!prev || prev.listId !== listId) return prev;
          const results = [...prev.results];
          results[i] = r;
          return { ...prev, results };
        });
      },
    )
      .then((results) => {
        if (c.signal.aborted) return;
        setRun((prev) => (prev && prev.listId === listId ? { ...prev, running: false } : prev));
        void recordResult({
          toolId: 'reach',
          title: `Reachability: ${name}`,
          summary: summarise(results).text,
          href: `#/reach?list=${encodeURIComponent(listId)}`,
        });
      })
      .catch((e: unknown) => {
        if (!(e instanceof ProbeAborted)) toast(String(e), 4000);
        setRun((prev) => (prev && prev.listId === listId ? { ...prev, running: false } : prev));
      });
  };

  const stop = () => {
    ctrl.current?.abort();
    setRun((prev) => (prev ? { ...prev, running: false } : prev));
  };

  const choose = (id: string) => {
    if (running) stop();
    setListParam(id);
  };

  const done = current ? (current.results.filter(Boolean) as ProbeResult[]) : [];
  const sum = summarise(done);

  const doc = (): ExportDoc | null => {
    if (!current || !done.length) return null;
    const complete = done.length === current.hosts.length;
    return {
      title: `Reachability: ${selected.name}`,
      inputs: [
        ['List', selected.name],
        ['Hosts', String(current.hosts.length)],
        ['Summary', `${sum.text}${complete ? '' : ' (stopped early)'}`],
      ],
      results: exportRows(done),
      notes: `HTTPS (TCP 443) from a web browser only. Not tested: ping/ICMP, other TCP ports, UDP (e.g. Teams media 3478-3481).${selected.note ? ` List note: ${selected.note}` : ''}`,
    };
  };

  return (
    <ToolScreen
      id="reach"
      actionBar={
        <>
          <ExportButton doc={doc} />
          {running ? (
            <button type="button" class="btn btn-secondary" onClick={stop}>
              <Square size={18} aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              class="btn btn-primary"
              disabled={!selected.hosts.length}
              onClick={start}
            >
              <Play size={18} aria-hidden="true" />
              Run all
            </button>
          )}
        </>
      }
    >
      <div class="card reach-limit" role="note">
        <div class="t-headline">HTTPS only</div>
        <div class="t-subhead muted">
          A web app can only test HTTPS (TCP 443) to each host. It can't ping, test other TCP ports,
          or UDP (Teams media 3478–3481). Use a computer on the same network for those.
        </div>
      </div>

      <Section header="List">
        <div class="pad">
          <div class="chips" role="group" aria-label="Host list">
            {all.map((l) => (
              <button
                key={l.id}
                type="button"
                class="chip"
                aria-pressed={l.id === selected.id}
                onClick={() => choose(l.id)}
              >
                {l.name}
              </button>
            ))}
            <button type="button" class="chip" onClick={() => setEditing({ name: '', hosts: '' })}>
              <Plus size={14} aria-hidden="true" /> New list
            </button>
          </div>
        </div>
      </Section>

      <Section
        header={`${selected.name} · ${selected.hosts.length} host${selected.hosts.length === 1 ? '' : 's'}`}
        footer={selected.note}
      >
        {current && (
          <div class="row reach-progress" role="status" aria-live="polite">
            <progress max={current.hosts.length} value={done.length} aria-label="Progress" />
            <span class="t-subhead mono">
              {running
                ? `${done.length}/${current.hosts.length} checked`
                : sum.text + (done.length < current.hosts.length ? ' (stopped)' : '')}
            </span>
          </div>
        )}
        {selected.hosts.map((h, i) => {
          const r = current?.results[i];
          if (!r)
            return (
              <ResultRow
                key={h}
                label={current && running ? 'Checking…' : 'Not run yet'}
                value={h}
              />
            );
          return (
            <ResultRow
              key={h}
              label={r.status === 'ok' ? `Reachable · ${r.ms} ms` : r.error}
              value={h}
              trailing={
                <StatusPill
                  status={r.status === 'ok' ? 'ok' : 'fail'}
                  label={r.status === 'ok' ? 'OK' : r.status === 'timeout' ? 'Timeout' : 'Blocked'}
                />
              }
            />
          );
        })}
      </Section>

      <div class="pad stack">
        {selected.custom ? (
          <button
            type="button"
            class="btn btn-secondary btn-block"
            onClick={() =>
              setEditing({
                id: selected.custom!.id,
                name: selected.custom!.name,
                hosts: selected.custom!.hosts.join('\n'),
              })
            }
          >
            <Pencil size={18} aria-hidden="true" /> Edit list
          </button>
        ) : (
          <button
            type="button"
            class="btn btn-secondary btn-block"
            onClick={() =>
              setEditing({ name: `${selected.name} (copy)`, hosts: selected.hosts.join('\n') })
            }
          >
            <CopyPlus size={18} aria-hidden="true" /> Copy to a custom list
          </button>
        )}
        {selected.source && (
          <a
            class="btn btn-plain btn-block"
            href={selected.source}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={18} aria-hidden="true" /> Vendor allowlist docs
          </a>
        )}
      </div>
      <p class="section-footer">
        Reachable means DNS, TCP 443 and the TLS handshake worked from this phone. Blocked can also
        mean the host refuses cross-site requests; to double-check, open https://host in Safari.
        Lists are a starting point; the vendor docs are the authority.
      </p>

      <ListEditor
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={(id) => setListParam(customListId(id))}
        onDeleted={() => setListParam('m365')}
      />
    </ToolScreen>
  );
}

function ListEditor({
  editing,
  onClose,
  onSaved,
  onDeleted,
}: {
  editing: Editing;
  onClose: () => void;
  onSaved: (id: number) => void;
  onDeleted: () => void;
}) {
  const [name, setName] = useState('');
  const [hosts, setHosts] = useState('');
  useEffect(() => {
    if (editing) {
      setName(editing.name);
      setHosts(editing.hosts);
    }
  }, [editing]);
  const parsed = parseHostList(hosts);
  const isNew = editing?.id === undefined;

  const save = async () => {
    try {
      if (isNew) onSaved(await addList(name, hosts));
      else {
        await updateList(editing!.id!, name, hosts);
        onSaved(editing!.id!);
      }
      toast(isNew ? 'List added' : 'List saved');
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 4000);
    }
  };

  const remove = async () => {
    if (!editing?.id || !confirm(`Delete the list “${name || 'Untitled'}”?`)) return;
    await deleteList(editing.id);
    toast('List deleted');
    onDeleted();
    onClose();
  };

  return (
    <BottomSheet open={!!editing} onClose={onClose} title={isNew ? 'New list' : 'Edit list'}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div class="group" style={{ marginTop: '12px' }}>
          <InputRow
            id="reach-name"
            label="Name"
            value={name}
            onInput={setName}
            placeholder="Office firewall"
            paste={false}
            enterKeyHint="next"
          />
          <InputRow
            id="reach-hosts"
            label="Hosts (one per line, no paths)"
            value={hosts}
            onInput={setHosts}
            placeholder={'portal.example.com\napi.example.com'}
            multiline
          />
        </div>
        <p class="section-footer" role={parsed.errors.length ? 'alert' : undefined}>
          {parsed.errors.length
            ? parsed.errors.map((e) => `${e.line}: ${e.error}`).join(' · ')
            : `${parsed.hosts.length} host${parsed.hosts.length === 1 ? '' : 's'}. Public host names only; stored on this device.`}
        </p>
        <div class="stack" style={{ marginTop: '8px' }}>
          <button
            type="submit"
            class="btn btn-primary btn-block"
            disabled={!name.trim() || !parsed.hosts.length || parsed.errors.length > 0}
          >
            {isNew ? 'Add list' : 'Save'}
          </button>
          {!isNew && (
            <button
              type="button"
              class="btn btn-destructive btn-block"
              onClick={() => void remove()}
            >
              Delete list
            </button>
          )}
        </div>
      </form>
    </BottomSheet>
  );
}
