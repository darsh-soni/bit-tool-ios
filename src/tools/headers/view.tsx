import { useEffect, useState } from 'preact/hooks';
import { Eraser, MailSearch } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import { Section, InputRow, ResultRow, EmptyState, StatusPill, ExportButton } from '../../ui';
import type { ExportDoc, Pairs } from '../../lib/export';
import { formatDate } from '../../lib/export';
import { analyze, formatDelay, shortSummary, type AuthResult, type Hop } from './logic';
import { SAMPLE_HEADERS } from './sample';
import './style.css';

const authLabel = (r: AuthResult) =>
  r.method === 'compauth' ? 'CompAuth' : r.method.toUpperCase();

const signed = (d: number) => (d >= 0 ? `+${formatDelay(d)}` : formatDelay(d));

function hopValue(h: Hop): string {
  const parts = [`${h.from ?? '?'} → ${h.by ?? '?'}`];
  if (h.ips.length) parts.push(h.ips.join(', '));
  if (h.with) parts.push(`with ${h.with}`);
  if (h.time !== null) parts.push(formatDate(new Date(h.time)));
  else if (h.rawDate) parts.push(h.rawDate);
  return parts.join(' · ');
}

export default function HeadersView() {
  // Headers can hold personal data: keep them in memory; a deep-link `q` is read, then stripped.
  const [q] = useParam('q');
  const [text, setText] = useState(q);
  useEffect(() => {
    if (q) {
      setText(q);
      updateParams({ q: undefined });
    }
  }, [q]);

  const a = text.trim() ? analyze(text) : null;
  const summary = a ? shortSummary(a) : '';

  useEffect(() => {
    if (!summary) return;
    const t = setTimeout(() => {
      void recordResult({ toolId: 'headers', title: 'Email headers', summary, href: '#/headers' });
    }, 1500);
    return () => clearTimeout(t);
  }, [summary]);

  const auth = a ? (a.auth.length ? a.auth : a.arc) : [];

  const doc = (): ExportDoc | null => {
    if (!a) return null;
    const rows: Pairs = [...a.summary];
    for (const r of auth) rows.push([authLabel(r), `${r.result} ${r.detail}`.trim()]);
    a.hops.forEach((h) =>
      rows.push([
        `Hop ${h.index}${h.delay !== null ? ` (${signed(h.delay)})` : ''}${h.slow ? ' SLOW' : ''}`,
        hopValue(h),
      ]),
    );
    if (a.totalSeconds !== null) rows.push(['Total delivery time', formatDelay(a.totalSeconds)]);
    for (const m of a.ms) rows.push([m.label, m.meaning ? `${m.value} (${m.meaning})` : m.value]);
    return { title: 'Email header analysis', results: rows, notes: a.warnings.join(' ') };
  };

  return (
    <ToolScreen
      id="headers"
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-secondary"
            disabled={!text}
            onClick={() => setText('')}
          >
            <Eraser size={18} aria-hidden="true" />
            Clear
          </button>
          <ExportButton doc={doc} primary />
        </>
      }
    >
      <Section footer="Analyzed on this device only; nothing is saved or sent. In Outlook: open the message › … › View › View message source / details.">
        <InputRow
          label="Raw message headers"
          value={text}
          onInput={setText}
          placeholder="Received: from …"
          multiline
        />
      </Section>

      {!text.trim() && (
        <EmptyState
          icon={<MailSearch size={40} aria-hidden="true" />}
          title="Email header analyzer"
          text="Paste the full headers to check SPF, DKIM and DMARC, trace each hop and spot delays. Works offline."
          sample="sample headers"
          onSample={() => setText(SAMPLE_HEADERS)}
        />
      )}
      {text.trim() && !a && (
        <p class="section-footer" role="alert">
          No header lines found. Headers look like “Name: value”, for example “Received: from …”.
        </p>
      )}

      {a && (
        <>
          {a.warnings.map((w) => (
            <div key={w} class="card headers-warning" role="alert">
              <StatusPill status="warn" label="Check" />
              <span class="t-subhead">{w}</span>
            </div>
          ))}

          {a.summary.length > 0 && (
            <Section header="Summary">
              {a.summary.map(([k, v]) => (
                <ResultRow key={k} label={k} value={v} mono={k === 'Message-ID'} />
              ))}
            </Section>
          )}

          <Section
            header="Authentication"
            footer={
              auth.length === 0
                ? 'No Authentication-Results header. It is added by the receiving server, so copy the headers from the recipient mailbox.'
                : a.auth.length === 0
                  ? 'From ARC-Authentication-Results (an earlier server); no Authentication-Results header.'
                  : 'From the most recent Authentication-Results header (your receiving server).'
            }
          >
            {auth.map((r) => (
              <ResultRow
                key={r.method}
                label={authLabel(r)}
                value={r.detail || r.result}
                trailing={<StatusPill status={r.status} label={r.result} />}
              />
            ))}
            {auth.length === 0 && (
              <div class="row">
                <StatusPill status="info" label="None found" />
              </div>
            )}
          </Section>

          <Section
            header={`Received chain · ${a.hops.length} hop${a.hops.length === 1 ? '' : 's'}, oldest first`}
            footer={
              a.totalSeconds !== null
                ? `Total delivery time ${formatDelay(a.totalSeconds)}. Hops over 60 s are flagged.`
                : 'Hops over 60 s are flagged.'
            }
          >
            {a.hops.map((h) => (
              <ResultRow
                key={h.index}
                label={`Hop ${h.index}${h.delay !== null ? ` · ${signed(h.delay)}` : ''}`}
                value={hopValue(h)}
                trailing={h.slow ? <StatusPill status="warn" label="Slow" /> : undefined}
              />
            ))}
            {a.hops.length === 0 && (
              <div class="row">
                <span class="muted">No Received headers.</span>
              </div>
            )}
          </Section>

          {a.ms.length > 0 && (
            <Section header="Microsoft 365">
              {a.ms.map((m) => (
                <ResultRow
                  key={m.label}
                  label={m.label}
                  value={m.meaning ? `${m.value} · ${m.meaning}` : m.value}
                  trailing={m.status ? <StatusPill status={m.status} /> : undefined}
                />
              ))}
            </Section>
          )}

          <details class="headers-all">
            <summary>All headers ({a.headers.length})</summary>
            <dl class="mono">
              {a.headers.map((h, i) => (
                <div key={i}>
                  <dt>{h.name}</dt>
                  <dd>{h.value}</dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      )}
    </ToolScreen>
  );
}
