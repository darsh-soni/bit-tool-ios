import { useEffect, useState } from 'preact/hooks';
import { ExternalLink, Play, ShieldCheck } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { useAsync } from '../../app/lookup';
import { recordResult } from '../../app/state';
import {
  Section,
  InputRow,
  ResultRow,
  SwitchRow,
  EmptyState,
  StatusPill,
  ExportButton,
  ProviderLine,
  LookupError,
  Loading,
} from '../../ui';
import { FetchError, fetchJson } from '../../lib/fetcher';
import type { ExportDoc } from '../../lib/export';
import {
  CRT_TIMEOUT_MS,
  PROVIDER,
  certDomain,
  certExpiry,
  crtJsonUrl,
  crtPageUrl,
  day,
  exportRows,
  isNotYetValid,
  isValidNow,
  parseCrtSh,
  type Cert,
} from './logic';
import './style.css';

interface Outcome {
  domain: string;
  subdomains: boolean;
  certs: Cert[];
  ms: number;
  at: Date;
}

const SAMPLE = 'bercell.com';
const PAGE = 50;

function CertBlock({ c, now }: { c: Cert; now: Date }) {
  const g = certExpiry(c, now);
  const future = isNotYetValid(c, now);
  return (
    <Section header={c.commonName}>
      <div class="row certs-head">
        {future ? (
          <StatusPill status="info" label="Not valid yet" />
        ) : g ? (
          <StatusPill status={g.status} label={g.text} />
        ) : null}
      </div>
      <ResultRow label="Issuer" value={c.issuer} mono={false} />
      <ResultRow label="Valid" value={`${day(c.notBefore)} → ${day(c.notAfter)}`} />
      <ResultRow
        label={`Names (SANs) · ${c.sans.length}`}
        value={c.sans.join(', ') || c.commonName}
      />
      <ResultRow label="Serial" value={c.serial} />
    </Section>
  );
}

export default function CertsView() {
  const [d, setD] = useParam('d');
  const [s] = useParam('s');
  const [v] = useParam('v');
  const subdomains = s === '1';
  const validOnly = v === '1';
  const domain = certDomain(d);
  const { state, run } = useAsync<Outcome>();
  const [shown, setShown] = useState(PAGE);

  const lookup = (input = d, subs = subdomains) => {
    const dom = certDomain(input);
    if (!dom) return;
    setShown(PAGE);
    void run(async (signal) => {
      const r = await fetchJson<unknown>(PROVIDER, crtJsonUrl(dom, subs), {
        signal,
        timeoutMs: CRT_TIMEOUT_MS,
      });
      let certs: Cert[];
      try {
        certs = parseCrtSh(r.data);
      } catch (e) {
        throw new FetchError('parse', PROVIDER, e instanceof Error ? e.message : String(e));
      }
      const out: Outcome = { domain: dom, subdomains: subs, certs, ms: r.ms, at: new Date() };
      const valid = certs.filter((c) => isValidNow(c, out.at)).length;
      void recordResult({
        toolId: 'certs',
        title: `Certificates ${subs ? '*.' : ''}${dom}`,
        summary: `${certs.length} certificate${certs.length === 1 ? '' : 's'} · ${valid} valid now`,
        href: `#/certs?d=${encodeURIComponent(dom)}${subs ? '&s=1' : ''}`,
      });
      return out;
    });
  };

  useEffect(() => {
    if (d.trim()) lookup();
  }, []);

  const now = state.status === 'done' ? state.data.at : new Date();
  const list =
    state.status === 'done'
      ? validOnly
        ? state.data.certs.filter((c) => isValidNow(c, now))
        : state.data.certs
      : [];

  const doc = (): ExportDoc | null => {
    if (state.status !== 'done') return null;
    const o = state.data;
    return {
      title: `Certificates: ${o.subdomains ? '*.' : ''}${o.domain}`,
      inputs: [
        ['Domain', o.domain],
        ['Subdomains', o.subdomains ? 'Included' : 'No'],
        ['Filter', validOnly ? 'Valid now' : 'All'],
      ],
      results: list.length ? exportRows(list, now) : 'No certificates found',
      provider: `${PROVIDER} (Certificate Transparency logs)`,
    };
  };

  const blocked =
    state.status === 'error' &&
    state.error instanceof FetchError &&
    (state.error.kind === 'network' ||
      state.error.kind === 'timeout' ||
      state.error.kind === 'http');
  const lastDomain = domain ?? '';

  return (
    <ToolScreen
      id="certs"
      actionBar={
        <>
          <ExportButton doc={doc} />
          <button
            type="button"
            class="btn btn-primary"
            disabled={!domain || state.status === 'loading'}
            onClick={() => lookup()}
          >
            <Play size={18} aria-hidden="true" />
            {state.status === 'loading' ? 'Searching…' : 'Search'}
          </button>
        </>
      }
    >
      <Section footer="From public Certificate Transparency logs. A web app can't read the live certificate a server presents; this shows what was issued.">
        <InputRow
          label="Domain"
          value={d}
          onInput={setD}
          placeholder="example.com"
          type="url"
          inputMode="url"
          onEnter={() => lookup()}
        />
        <SwitchRow
          label="Include subdomains"
          detail="Searches %.domain; can be slow for big domains"
          checked={subdomains}
          onChange={(on) => {
            updateParams({ s: on ? '1' : undefined });
            if (domain) lookup(d, on);
          }}
        />
        <SwitchRow
          label="Valid now only"
          checked={validOnly}
          onChange={(on) => updateParams({ v: on ? '1' : undefined })}
        />
      </Section>

      {!d.trim() && state.status === 'idle' && (
        <EmptyState
          icon={<ShieldCheck size={40} aria-hidden="true" />}
          title="Certificate lookup"
          text="Certificates issued for a domain, from Certificate Transparency logs (crt.sh), with issuer, names and days left."
          sample={SAMPLE}
          onSample={() => {
            setD(SAMPLE);
            lookup(SAMPLE);
          }}
        />
      )}
      {d.trim() && !domain && (
        <p class="section-footer" role="alert">
          Enter a domain (example.com).
        </p>
      )}
      {state.status === 'loading' && (
        <Loading label="Searching Certificate Transparency logs (crt.sh can take 20 s)…" />
      )}
      {state.status === 'error' && !blocked && (
        <LookupError error={state.error} onRetry={() => lookup()} />
      )}
      {state.status === 'error' && blocked && (
        <div class="card certs-blocked" role="alert">
          <div class="t-headline">
            {state.error instanceof FetchError && state.error.kind === 'network'
              ? "crt.sh didn't allow the request from this browser"
              : state.error instanceof FetchError && state.error.kind === 'timeout'
                ? 'crt.sh is too slow right now'
                : 'crt.sh had a problem'}
          </div>
          <div class="t-subhead muted">
            {state.error.message} Open the search in Safari instead; crt.sh is often busy, so trying
            again later can also work.
          </div>
          <div class="certs-actions">
            {lastDomain && (
              <a
                class="btn btn-secondary btn-small"
                href={crtPageUrl(lastDomain, subdomains)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={16} aria-hidden="true" /> Open crt.sh in Safari
              </a>
            )}
            <button type="button" class="btn btn-plain btn-small" onClick={() => lookup()}>
              Try again
            </button>
          </div>
        </div>
      )}
      {state.status === 'done' && (
        <>
          <div class="card certs-summary" role="status">
            <div class="t-headline mono">
              {state.data.subdomains ? '%.' : ''}
              {state.data.domain}
            </div>
            <div class="t-subhead">
              {state.data.certs.length} certificate{state.data.certs.length === 1 ? '' : 's'} ·{' '}
              {state.data.certs.filter((c) => isValidNow(c, now)).length} valid now
              {validOnly ? ' · showing valid only' : ''}
            </div>
          </div>
          {list.length === 0 && (
            <p class="section-footer">
              {state.data.certs.length
                ? 'No certificate is valid right now.'
                : 'No certificates found in the logs for this name.'}
            </p>
          )}
          {list.slice(0, shown).map((c) => (
            <CertBlock key={`${c.issuerFull}|${c.serial}`} c={c} now={now} />
          ))}
          {list.length > shown && (
            <div class="pad">
              <button
                type="button"
                class="btn btn-secondary btn-block"
                onClick={() => setShown(shown + PAGE)}
              >
                Show more ({list.length - shown} left)
              </button>
            </div>
          )}
          <ProviderLine
            provider={PROVIDER}
            ms={state.data.ms}
            extra="Certificate Transparency logs"
          />
        </>
      )}
    </ToolScreen>
  );
}
