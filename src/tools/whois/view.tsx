import { useEffect } from 'preact/hooks';
import { Earth, Play } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { useAsync } from '../../app/lookup';
import { recordResult } from '../../app/state';
import {
  Section,
  InputRow,
  ResultRow,
  EmptyState,
  StatusPill,
  ExportButton,
  ProviderLine,
  LookupError,
  Loading,
  type Status,
} from '../../ui';
import { FetchError } from '../../lib/fetcher';
import { rdapLookup, registryHost, type RdapSummary } from '../../lib/rdap';
import type { ExportDoc, Pairs } from '../../lib/export';
import {
  explainStatus,
  formatDay,
  gradeDnssec,
  gradeExpiry,
  gradeHolds,
  gradeTransferLock,
  planWhois,
} from './logic';
import './style.css';

interface Outcome {
  kind: 'domain' | 'ip';
  asked: string;
  name: string;
  data: RdapSummary;
  registry: string;
  ms: number;
}

interface Grade {
  title: string;
  status: Status;
  summary: string;
  fix?: string;
}

function grades(o: Outcome, now = new Date()): Grade[] {
  if (o.kind !== 'domain') return [];
  const out: Grade[] = [];
  const exp = gradeExpiry(o.data.expires, now);
  if (exp)
    out.push({
      title: 'Expiry',
      status: exp.status,
      summary: `${formatDay(o.data.expires)} · ${exp.text}`,
      fix:
        exp.status === 'fail'
          ? 'Renew now at the registrar; mail and web stop when the domain lapses.'
          : exp.status === 'warn'
            ? 'Renew soon, or check that auto-renew and the card on file are current.'
            : undefined,
    });
  else out.push({ title: 'Expiry', status: 'info', summary: 'Registry doesn’t publish it.' });
  const holds = gradeHolds(o.data.status);
  if (holds) out.push({ title: 'Hold / deletion', ...holds });
  out.push({ title: 'Transfer lock', ...gradeTransferLock(o.data.status) });
  const dnssec = gradeDnssec(o.data.dnssec);
  if (dnssec) out.push({ title: 'DNSSEC', ...dnssec });
  return out;
}

function detailPairs(o: Outcome): Pairs {
  const d = o.data;
  const p: Pairs = [];
  const add = (k: string, v: string | undefined) => v && p.push([k, v]);
  if (o.kind === 'domain') {
    add('Domain', o.name);
    add('Registrar', d.registrar);
    add('Registrar IANA ID', d.registrarId);
    add('Created', formatDay(d.registered));
    add('Updated', formatDay(d.updated));
    add('Expires', formatDay(d.expires));
    d.nameservers.forEach((n, i) => add(`Nameserver ${i + 1}`, n));
  } else {
    add('Network name', d.netName);
    add('Organisation', d.org);
    add('Range', d.range);
    add('CIDR', d.cidrs?.join(', '));
    add('ASN', d.asns?.map((n) => `AS${n}`).join(', '));
    add('Country', d.country);
    add('Abuse contact', d.abuseEmail);
    add('Registered', formatDay(d.registered));
    add('Updated', formatDay(d.updated));
  }
  return p;
}

const MONO = new Set(['Domain', 'Range', 'CIDR', 'ASN', 'Network name', 'Registrar IANA ID']);

export default function WhoisView() {
  const [q, setQ] = useParam('q');
  const { state, run } = useAsync<Outcome>();
  const plan = planWhois(q);

  const lookup = (input = q) => {
    const t = planWhois(input);
    if (t.kind === 'invalid') return;
    void run(async (signal) => {
      let res;
      let name = t.kind === 'ip' ? t.ip : t.name;
      if (t.kind === 'ip') res = await rdapLookup('ip', t.ip, { signal });
      else {
        // Host names: walk up to the registered domain (RDAP 404s on subdomains).
        for (const [i, c] of t.candidates.entries()) {
          try {
            res = await rdapLookup('domain', c, { signal });
            name = c;
            break;
          } catch (e) {
            const last = i === t.candidates.length - 1;
            if (last || !(e instanceof FetchError && e.kind === 'http' && e.status === 404))
              throw e instanceof FetchError && e.status === 404
                ? new Error(
                    `No RDAP record for ${t.name}. It may not be registered, or its registry doesn’t offer RDAP.`,
                  )
                : e;
          }
        }
      }
      const out: Outcome = {
        kind: t.kind,
        asked: t.kind === 'ip' ? t.ip : t.name,
        name,
        data: res!.data,
        registry: registryHost(res!.finalUrl),
        ms: res!.ms,
      };
      const exp = gradeExpiry(out.data.expires, new Date());
      void recordResult({
        toolId: 'whois',
        title: `WHOIS ${name}`,
        summary:
          t.kind === 'domain'
            ? [out.data.registrar, exp?.text].filter(Boolean).join(' · ') || out.registry
            : [out.data.org ?? out.data.netName, out.data.range].filter(Boolean).join(' · '),
        href: `#/whois?q=${encodeURIComponent(name)}`,
      });
      return out;
    });
  };

  useEffect(() => {
    if (q.trim()) lookup();
  }, []);

  const doc = (): ExportDoc | null => {
    if (state.status !== 'done') return null;
    const o = state.data;
    const rows: Pairs = [
      ...grades(o).map((g): [string, string] => [
        g.title,
        `${g.status.toUpperCase()}: ${g.summary}${g.fix ? ` Fix: ${g.fix}` : ''}`,
      ]),
      ...detailPairs(o),
      ...o.data.status.map((s): [string, string] => ['Status', `${s} (${explainStatus(s).text})`]),
    ];
    return {
      title: `WHOIS (RDAP): ${o.name}`,
      inputs: [['Query', o.asked]],
      results: rows,
      provider: `RDAP via ${o.registry}`,
    };
  };

  return (
    <ToolScreen
      id="whois"
      actionBar={
        <>
          <ExportButton doc={doc} />
          <button
            type="button"
            class="btn btn-primary"
            disabled={plan.kind === 'invalid' || state.status === 'loading'}
            onClick={() => lookup()}
          >
            <Play size={18} aria-hidden="true" />
            {state.status === 'loading' ? 'Looking up…' : 'Look up'}
          </button>
        </>
      }
    >
      <Section>
        <InputRow
          label="Domain or IP"
          value={q}
          onInput={setQ}
          placeholder="example.com"
          type="url"
          inputMode="url"
          onEnter={() => lookup()}
        />
      </Section>

      {!q.trim() && state.status === 'idle' && (
        <EmptyState
          icon={<Earth size={40} aria-hidden="true" />}
          title="WHOIS (RDAP)"
          text="Registrar, dates and expiry, nameservers, status and transfer lock for a domain; owner and range for an IP."
          sample="bercell.com"
          onSample={() => {
            setQ('bercell.com');
            lookup('bercell.com');
          }}
        />
      )}
      {q.trim() && plan.kind === 'invalid' && (
        <p class="section-footer" role="alert">
          Enter a domain (example.com), an email address, a URL or an IP.
        </p>
      )}
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <LookupError error={state.error} onRetry={() => lookup()} />}
      {state.status === 'done' && (
        <>
          {state.data.kind === 'domain' && (
            <Section
              header="Health"
              footer={
                state.data.name !== state.data.asked
                  ? `RDAP only covers registered domains, so this is ${state.data.name}.`
                  : undefined
              }
            >
              {grades(state.data).map((g) => (
                <div key={g.title} class="row whois-grade">
                  <div class="row-main">
                    <div class="t-headline">{g.title}</div>
                    <div class="t-subhead">{g.summary}</div>
                    <StatusPill status={g.status} fix={g.fix} />
                  </div>
                </div>
              ))}
            </Section>
          )}
          <Section header={state.data.kind === 'domain' ? 'Registration' : 'Network'}>
            {detailPairs(state.data).map(([k, v]) => (
              <ResultRow key={k} label={k} value={v} mono={MONO.has(k) || k.startsWith('Name')} />
            ))}
          </Section>
          {state.data.data.status.length > 0 && (
            <Section header="Status">
              {state.data.data.status.map((s) => {
                const e = explainStatus(s);
                return <ResultRow key={s} label={e.label} value={e.text} mono={false} />;
              })}
            </Section>
          )}
          <ProviderLine provider={state.data.registry} ms={state.data.ms} extra="via rdap.org" />
        </>
      )}
    </ToolScreen>
  );
}
