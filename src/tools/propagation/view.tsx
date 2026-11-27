import { useEffect, useRef, useState } from 'preact/hooks';
import { Play, Radar } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import {
  Section,
  InputRow,
  ResultRow,
  EmptyState,
  StatusPill,
  ExportButton,
  LookupError,
  type Status,
} from '../../ui';
import { FetchError, fetchJson } from '../../lib/fetcher';
import { parseDoh, type RRType } from '../../lib/doh';
import type { ExportDoc, Pairs } from '../../lib/export';
import { formatTtl } from '../dns/logic';
import {
  PROP_TYPES,
  PUBLIC_RESOLVERS,
  answerFor,
  compare,
  matchesExpected,
  parseType,
  propagationName,
  summaryText,
  type Outcome,
} from './logic';
import './style.css';

/** null while waiting for that resolver. */
type RowState = Outcome | null;

interface Run {
  name: string;
  type: RRType;
  rows: Record<string, RowState>;
}

const SAMPLE = 'bercell.com';
const nameOf = (id: string) => PUBLIC_RESOLVERS.find((r) => r.id === id)?.name ?? id;

export default function PropagationView() {
  const [d, setD] = useParam('d');
  const [t] = useParam('t', 'A');
  const [expected, setExpected] = useParam('e');
  const type = parseType(t);
  const name = propagationName(d);
  const [run, setRun] = useState<Run | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const lookup = (input = d, ty = type) => {
    const n = propagationName(input);
    if (!n) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const rows: Record<string, RowState> = Object.fromEntries(
      PUBLIC_RESOLVERS.map((r) => [r.id, null as RowState]),
    );
    setRun({ name: n, type: ty, rows });
    const done: Outcome[] = [];
    void Promise.all(
      PUBLIC_RESOLVERS.map(async (r) => {
        let out: Outcome;
        try {
          const res = await fetchJson<unknown>(`${r.name} DNS`, r.url(n, ty), {
            signal: c.signal,
            headers: r.headers,
          });
          out = { id: r.id, ok: true, answer: answerFor(parseDoh(res.data), ty), ms: res.ms };
        } catch (e) {
          out = {
            id: r.id,
            ok: false,
            error: e instanceof Error ? e.message : String(e),
            offline: e instanceof FetchError && e.kind === 'offline',
          };
        }
        if (c.signal.aborted) return;
        done.push(out);
        setRun((prev) =>
          prev && prev.name === n && prev.type === ty
            ? { ...prev, rows: { ...prev.rows, [r.id]: out } }
            : prev,
        );
      }),
    ).then(() => {
      if (c.signal.aborted) return;
      const cons = compare(done);
      if (cons.state === 'none') return;
      void recordResult({
        toolId: 'propagation',
        title: `${ty} ${n}`,
        summary: summaryText(cons, nameOf),
        href: `#/propagation?d=${encodeURIComponent(n)}&t=${ty}`,
      });
    });
  };

  useEffect(() => {
    if (d.trim()) lookup();
  }, []);

  const outcomes = run ? (Object.values(run.rows).filter((r) => r !== null) as Outcome[]) : [];
  const loading = !!run && Object.values(run.rows).some((r) => r === null);
  const cons = compare(outcomes);
  const allOffline =
    !!run && !loading && outcomes.length > 0 && outcomes.every((o) => !o.ok && o.offline);
  const exp = expected.trim();

  const rowStatus = (o: Outcome): { status: Status; label: string } => {
    if (!o.ok) return { status: 'fail', label: 'Failed' };
    if (exp && run) {
      return matchesExpected(run.type, o.answer, exp)
        ? { status: 'ok', label: 'Expected' }
        : { status: 'warn', label: 'Not expected' };
    }
    if (cons.odd.includes(o.id)) return { status: 'warn', label: 'Odd one out' };
    if (cons.state === 'all-match' || cons.majority.includes(o.id))
      return { status: 'ok', label: 'Matches' };
    return { status: 'info', label: 'Differs' };
  };

  const doc = (): ExportDoc | null => {
    if (!run || loading || allOffline) return null;
    const rows: Pairs = [['Consensus', summaryText(cons, nameOf)]];
    for (const r of PUBLIC_RESOLVERS) {
      const o = run.rows[r.id];
      if (!o) continue;
      const s = rowStatus(o);
      if (!o.ok) {
        rows.push([r.name, `FAILED: ${o.error}`]);
        continue;
      }
      const vals = o.answer.values.length
        ? o.answer.values.join(' | ')
        : `(none, ${o.answer.rcode})`;
      const ttl = o.answer.ttl !== undefined ? `, TTL ${formatTtl(o.answer.ttl)}` : '';
      rows.push([`${r.name} (${s.label}${ttl}, ${o.ms} ms)`, vals]);
    }
    const inputs: Pairs = [
      ['Name', run.name],
      ['Type', run.type],
    ];
    if (exp) inputs.push(['Expected', exp]);
    return {
      title: `DNS propagation: ${run.type} ${run.name}`,
      inputs,
      results: rows,
      provider: `${PUBLIC_RESOLVERS.map((r) => r.name).join(', ')} (DNS over HTTPS)`,
      notes:
        'Public resolvers only; ISP and office resolvers can still hold older answers until their TTL expires.',
    };
  };

  const consPill: { status: Status; label: string } =
    cons.state === 'all-match'
      ? { status: 'ok', label: 'All match' }
      : cons.state === 'differ'
        ? { status: 'warn', label: 'Differ' }
        : { status: 'fail', label: 'No answers' };

  return (
    <ToolScreen
      id="propagation"
      actionBar={
        <>
          <ExportButton doc={doc} />
          <button
            type="button"
            class="btn btn-primary"
            disabled={!name || loading}
            onClick={() => lookup()}
          >
            <Play size={18} aria-hidden="true" />
            {loading ? 'Checking…' : 'Check'}
          </button>
        </>
      }
    >
      <Section>
        <InputRow
          label="Domain or host"
          value={d}
          onInput={setD}
          placeholder="example.com"
          type="url"
          inputMode="url"
          onEnter={() => lookup()}
        />
        <div class="pad">
          <div class="chips" role="group" aria-label="Record type">
            {PROP_TYPES.map((ty) => (
              <button
                key={ty}
                type="button"
                class="chip"
                aria-pressed={ty === type}
                onClick={() => {
                  updateParams({ t: ty === 'A' ? undefined : ty });
                  if (name) lookup(d, ty);
                }}
              >
                {ty}
              </button>
            ))}
          </div>
        </div>
        <InputRow
          label="Expected value (optional)"
          value={expected}
          onInput={setExpected}
          placeholder={
            type === 'MX' ? 'mail.example.com' : type === 'TXT' ? 'v=spf1 …' : '192.0.2.10'
          }
          onEnter={() => lookup()}
        />
      </Section>

      {!d.trim() && !run && (
        <EmptyState
          icon={<Radar size={40} aria-hidden="true" />}
          title="DNS propagation"
          text="Ask Cloudflare, Google, Quad9 and AdGuard the same question and compare answers, TTLs and speed."
          sample={SAMPLE}
          onSample={() => {
            setD(SAMPLE);
            lookup(SAMPLE);
          }}
        />
      )}
      {d.trim() && !name && (
        <p class="section-footer" role="alert">
          Enter a domain or host name (example.com, www.example.com).
        </p>
      )}

      {run && allOffline && (
        <LookupError
          error={
            new FetchError(
              'offline',
              'the DNS resolvers',
              "You're offline, so the resolvers can't be reached.",
            )
          }
          onRetry={() => lookup()}
        />
      )}

      {run && !allOffline && (
        <>
          <div class="card prop-summary" role="status" aria-live="polite">
            {loading ? (
              <span class="t-subhead muted">Asking {PUBLIC_RESOLVERS.length} resolvers…</span>
            ) : (
              <>
                <StatusPill status={consPill.status} label={consPill.label} />
                <div>
                  <div class="t-headline mono">
                    {run.type} {run.name}
                  </div>
                  <div class="t-subhead">{summaryText(cons, nameOf)}</div>
                </div>
              </>
            )}
          </div>
          {PUBLIC_RESOLVERS.map((r) => {
            const o = run.rows[r.id];
            if (o === undefined) return null;
            if (o === null)
              return (
                <Section key={r.id} header={r.name}>
                  <div class="row">
                    <span class="spinner" aria-hidden="true" />
                    <span class="t-subhead muted">Waiting for {r.name}…</span>
                  </div>
                </Section>
              );
            const s = rowStatus(o);
            const meta = o.ok
              ? `${o.ms} ms${o.answer.ttl !== undefined ? ` · TTL ${formatTtl(o.answer.ttl)}` : ''}`
              : '';
            return (
              <Section key={r.id} header={`${r.name}${meta ? ` · ${meta}` : ''}`}>
                <div class={`row prop-head${s.label === 'Odd one out' ? ' prop-odd' : ''}`}>
                  <StatusPill status={s.status} label={s.label} fix={o.ok ? undefined : o.error} />
                </div>
                {o.ok &&
                  (o.answer.values.length ? (
                    o.answer.values.map((v) => (
                      <ResultRow key={v} label={`${r.name} · ${run.type}`} value={v} />
                    ))
                  ) : (
                    <ResultRow
                      label={o.answer.rcode}
                      value={
                        o.answer.rcode === 'NXDOMAIN'
                          ? 'The name does not exist'
                          : `No ${run.type} records`
                      }
                      mono={false}
                    />
                  ))}
              </Section>
            );
          })}
          <p class="section-footer">
            These are four public resolvers, not every ISP or office resolver. Other resolvers can
            keep an older answer until its TTL runs out, then fetch the new one. A resolver that
            fails (network or CORS) doesn't affect the others.
          </p>
        </>
      )}
    </ToolScreen>
  );
}
