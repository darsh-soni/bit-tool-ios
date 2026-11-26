import { useEffect } from 'preact/hooks';
import { Mail, Play } from 'lucide-preact';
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
} from '../../ui';
import { dohQuery, txtValue, RESOLVERS, type RRType, type ResolverId } from '../../lib/doh';
import { currentResolver } from '../../lib/resolver';
import type { ExportDoc } from '../../lib/export';
import {
  CNAME_SPECS,
  countSpfLookups,
  exportRows,
  gradeAll,
  isSpf,
  mailDomain,
  summaryLine,
  worst,
  type Check,
  type MailAnswers,
} from './logic';
import './style.css';

interface Outcome {
  domain: string;
  checks: Check[];
  provider: string;
  ms: number;
}

const GROUPS: Check['group'][] = ['MX', 'SPF', 'DMARC', 'DKIM', 'Microsoft 365'];

function CheckBlock({ c }: { c: Check }) {
  return (
    <>
      <div class="row mail-check" data-status={c.status}>
        <div class="row-main">
          <div class="mail-check-title t-headline">{c.title}</div>
          <div class="t-subhead">{c.summary}</div>
          <div class="mail-check-pill">
            <StatusPill status={c.status} fix={c.fix} />
          </div>
        </div>
      </div>
      {c.values.map(([k, v], i) => (
        <ResultRow key={i} label={`${c.title} · ${k}`} value={v} />
      ))}
    </>
  );
}

async function runChecks(domain: string, res: ResolverId, signal: AbortSignal) {
  const q = (name: string, type: RRType) => dohQuery(name, type, res, { signal });
  const values = (r: Awaited<ReturnType<typeof q>>, type: RRType) =>
    r.data.answers
      .filter((a) => a.typeName === type)
      .map((a) => (type === 'TXT' ? txtValue(a.data) : a.data));
  const [mx, txt, dmarc, s1, s2, ...cn] = await Promise.all([
    q(domain, 'MX'),
    q(domain, 'TXT'),
    q(`_dmarc.${domain}`, 'TXT'),
    q(`selector1._domainkey.${domain}`, 'CNAME'),
    q(`selector2._domainkey.${domain}`, 'CNAME'),
    ...CNAME_SPECS.map((s) => q(`${s.label}.${domain}`, 'CNAME')),
  ]);
  const answers: MailAnswers = {
    mxRcode: mx.data.rcode,
    mx: values(mx, 'MX'),
    rootTxt: values(txt, 'TXT'),
    dmarcTxt: values(dmarc, 'TXT'),
    selector1: values(s1, 'CNAME'),
    selector2: values(s2, 'CNAME'),
    cnames: Object.fromEntries(CNAME_SPECS.map((s, i) => [s.id, values(cn[i]!, 'CNAME')])),
  };
  const spf = answers.rootTxt.some(isSpf)
    ? await countSpfLookups(domain, async (name) =>
        name === domain ? answers.rootTxt : values(await q(name, 'TXT'), 'TXT'),
      )
    : null;
  return gradeAll(domain, answers, spf);
}

export default function MailView() {
  const [d, setD] = useParam('d');
  const resolver = currentResolver();
  const { state, run } = useAsync<Outcome>();
  const domain = mailDomain(d);

  const check = (input = d) => {
    const dom = mailDomain(input);
    if (!dom) return;
    void run(async (signal) => {
      const t0 = performance.now();
      const checks = await runChecks(dom, resolver, signal);
      const out: Outcome = {
        domain: dom,
        checks,
        provider: RESOLVERS[resolver].name,
        ms: Math.round(performance.now() - t0),
      };
      void recordResult({
        toolId: 'mail',
        title: `Mail health ${dom}`,
        summary: summaryLine(checks),
        href: `#/mail?d=${encodeURIComponent(dom)}`,
      });
      return out;
    });
  };

  useEffect(() => {
    if (d.trim()) check();
  }, []);

  const doc = (): ExportDoc | null => {
    if (state.status !== 'done') return null;
    return {
      title: `Mail & M365 health: ${state.data.domain}`,
      inputs: [
        ['Domain', state.data.domain],
        ['Summary', summaryLine(state.data.checks)],
      ],
      results: exportRows(state.data.checks),
      provider: `${state.data.provider} (DNS over HTTPS)`,
    };
  };

  return (
    <ToolScreen
      id="mail"
      actionBar={
        <>
          <ExportButton doc={doc} />
          <button
            type="button"
            class="btn btn-primary"
            disabled={!domain || state.status === 'loading'}
            onClick={() => check()}
          >
            <Play size={18} aria-hidden="true" />
            {state.status === 'loading' ? 'Checking…' : 'Check'}
          </button>
        </>
      }
    >
      <Section>
        <InputRow
          label="Domain or email address"
          value={d}
          onInput={setD}
          placeholder="example.com"
          type="url"
          inputMode="url"
          onEnter={() => check()}
        />
      </Section>

      {!d.trim() && state.status === 'idle' && (
        <EmptyState
          icon={<Mail size={40} aria-hidden="true" />}
          title="Mail & M365 health"
          text="MX, SPF (with lookup count), DMARC, DKIM, autodiscover and Intune records, each graded with a fix."
          sample="bercell.com"
          onSample={() => {
            setD('bercell.com');
            check('bercell.com');
          }}
        />
      )}
      {d.trim() && !domain && (
        <p class="section-footer" role="alert">
          Enter a domain (example.com) or an email address.
        </p>
      )}
      {state.status === 'loading' && <Loading label="Checking DNS records…" />}
      {state.status === 'error' && <LookupError error={state.error} onRetry={() => check()} />}
      {state.status === 'done' && (
        <>
          <div class="card mail-summary" role="status">
            <StatusPill status={worst(state.data.checks)} />
            <div>
              <div class="t-headline mono">{state.data.domain}</div>
              <div class="t-subhead">{summaryLine(state.data.checks)}</div>
            </div>
          </div>
          {GROUPS.map((g) => {
            const cs = state.data.checks.filter((c) => c.group === g);
            if (!cs.length) return null;
            return (
              <Section key={g} header={g}>
                {cs.map((c) => (
                  <CheckBlock key={c.id} c={c} />
                ))}
              </Section>
            );
          })}
          <ProviderLine
            provider={state.data.provider}
            ms={state.data.ms}
            extra="resolver set in Settings"
          />
        </>
      )}
    </ToolScreen>
  );
}
