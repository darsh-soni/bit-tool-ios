import { useEffect } from 'preact/hooks';
import { Play, Server } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { useAsync } from '../../app/lookup';
import { recordResult } from '../../app/state';
import {
  Section,
  InputRow,
  ResultRow,
  EmptyState,
  SegmentedControl,
  ExportButton,
  ProviderLine,
  LookupError,
  Loading,
} from '../../ui';
import { dohQuery, RESOLVERS, type ResolverId, type RRType, type DohResult } from '../../lib/doh';
import { currentResolver } from '../../lib/resolver';
import type { ExportDoc, Pairs } from '../../lib/export';
import { TYPES, displayValue, formatTtl, planQueries, sortAnswers, type Query } from './logic';

interface Outcome {
  target: string;
  provider: string;
  ms: number;
  results: { query: Query; data: DohResult }[];
}

export default function DnsView() {
  const [d, setD] = useParam('d');
  const [t] = useParam('t', 'A');
  const [r] = useParam('r', currentResolver());
  const type = (t === 'ALL' || (TYPES as string[]).includes(t) ? t : 'A') as RRType | 'ALL';
  const resolver: ResolverId = r === 'google' ? 'google' : 'cloudflare';
  const { state, run } = useAsync<Outcome>();

  const lookup = (input = d, ty = type, res = resolver) => {
    const plan = planQueries(input, ty);
    if (plan.kind === 'invalid') return;
    void run(async (signal) => {
      const t0 = performance.now();
      const results = await Promise.all(
        plan.queries.map(async (query) => ({
          query,
          data: (await dohQuery(query.name, query.type, res, { signal })).data,
        })),
      );
      const out: Outcome = {
        target: plan.kind === 'ip' ? plan.ip : plan.name,
        provider: RESOLVERS[res].name,
        ms: Math.round(performance.now() - t0),
        results,
      };
      const count = results.reduce((n, x) => n + x.data.answers.length, 0);
      void recordResult({
        toolId: 'dns',
        title: `${plan.kind === 'ip' ? 'PTR' : ty} ${out.target}`,
        summary: `${count} record${count === 1 ? '' : 's'} · ${out.provider}`,
        href: `#/dns?d=${encodeURIComponent(input.trim())}&t=${ty}`,
      });
      return out;
    });
  };

  // Deep links (#/dns?d=…) run immediately.
  useEffect(() => {
    if (d.trim()) lookup();
  }, []);

  const plan = planQueries(d, type);
  const doc = (): ExportDoc | null => {
    if (state.status !== 'done') return null;
    const rows: Pairs = [];
    for (const { query, data } of state.data.results) {
      if (data.answers.length === 0) rows.push([`${query.type}`, `(none, ${data.rcode})`]);
      for (const a of sortAnswers(data.answers))
        rows.push([`${a.typeName} (TTL ${formatTtl(a.ttl)})`, displayValue(a)]);
    }
    return {
      title: `DNS lookup: ${state.data.target}`,
      inputs: [
        ['Name', state.data.target],
        ['Type', plan.kind === 'ip' ? 'PTR' : type],
      ],
      results: rows,
      provider: state.data.provider,
    };
  };

  return (
    <ToolScreen
      id="dns"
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
          label="Domain, host or IP"
          value={d}
          onInput={setD}
          placeholder="example.com"
          type="url"
          inputMode="url"
          onEnter={() => lookup()}
        />
        <div class="pad">
          <div class="chips" role="group" aria-label="Record type">
            {(['ALL', ...TYPES] as const).map((ty) => (
              <button
                key={ty}
                type="button"
                class="chip"
                aria-pressed={ty === type}
                disabled={plan.kind === 'ip' && ty !== 'PTR'}
                onClick={() => {
                  updateParams({ t: ty === 'A' ? undefined : ty });
                  if (d.trim()) lookup(d, ty);
                }}
              >
                {ty === 'ALL' ? 'All' : ty}
              </button>
            ))}
          </div>
          {plan.kind === 'ip' && (
            <p class="t-footnote muted" style={{ margin: '8px 0 0' }}>
              IP address: doing a reverse (PTR) lookup.
            </p>
          )}
        </div>
        <div class="row">
          <SegmentedControl<ResolverId>
            label="Resolver"
            value={resolver}
            onChange={(v) => {
              updateParams({ r: v === currentResolver() ? undefined : v });
              if (d.trim()) lookup(d, type, v);
            }}
            options={[
              { value: 'cloudflare', label: 'Cloudflare' },
              { value: 'google', label: 'Google' },
            ]}
          />
        </div>
      </Section>

      {!d.trim() && state.status === 'idle' && (
        <EmptyState
          icon={<Server size={40} aria-hidden="true" />}
          title="DNS lookup"
          text="A, AAAA, CNAME, MX, TXT, NS, SOA, SRV, CAA, and PTR for IPs. Tap any value to copy."
          sample="bercell.com"
          onSample={() => {
            setD('bercell.com');
            lookup('bercell.com', 'ALL');
            updateParams({ d: 'bercell.com', t: 'ALL' });
          }}
        />
      )}
      {d.trim() && plan.kind === 'invalid' && (
        <p class="section-footer" role="alert">
          Enter a domain (example.com), a host name, an email address or an IP.
        </p>
      )}
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <LookupError error={state.error} onRetry={() => lookup()} />}
      {state.status === 'done' && (
        <>
          {state.data.results.map(({ query, data }) => {
            const answers = sortAnswers(data.answers);
            return (
              <Section key={`${query.type}:${query.name}`} header={`${query.type} · ${query.name}`}>
                {answers.length === 0 ? (
                  <ResultRow
                    label={data.rcode === 'NOERROR' ? 'No records' : data.rcode}
                    value={
                      data.rcode === 'NXDOMAIN'
                        ? 'The name does not exist'
                        : `No ${query.type} records`
                    }
                    mono={false}
                  />
                ) : (
                  answers.map((a, i) => (
                    <ResultRow
                      key={i}
                      label={`${a.typeName} · TTL ${formatTtl(a.ttl)}${a.name !== query.name ? ` · ${a.name}` : ''}`}
                      value={displayValue(a)}
                    />
                  ))
                )}
              </Section>
            );
          })}
          <ProviderLine provider={state.data.provider} ms={state.data.ms} />
        </>
      )}
    </ToolScreen>
  );
}
