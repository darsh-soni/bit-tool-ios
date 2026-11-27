import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ChevronRight, LayoutDashboard, Play } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { recordResult } from '../../app/state';
import {
  Section,
  Row,
  InputRow,
  ResultRow,
  EmptyState,
  StatusPill,
  ExportButton,
  ProviderLine,
  LookupError,
  Loading,
} from '../../ui';
import { dohQuery, RESOLVERS } from '../../lib/doh';
import { currentResolver } from '../../lib/resolver';
import { FetchError, fetchJson } from '../../lib/fetcher';
import { RDAP_PROVIDER, rdapLookup, registryHost, type RdapSummary } from '../../lib/rdap';
import type { ExportDoc, Pairs } from '../../lib/export';
import { summaryLine, worst, statusWord, type Check } from '../mail/logic';
import { formatDay, gradeExpiry, planWhois } from '../whois/logic';
import {
  PROVIDER as TENANT_PROVIDER,
  isNoTenantStatus,
  openIdUrl,
  parseOpenIdConfig,
  type TenantInfo,
} from '../tenant/logic';
import {
  dnsSummary,
  firstFound,
  mailChecks,
  memoQuery,
  overviewDomain,
  shortList,
  toolLinks,
  topIssue,
  type DnsSummary,
} from './logic';
import './style.css';

type Card<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; data: T; ms: number; provider: string }
  | { status: 'error'; error: Error };

interface Reg {
  name: string;
  rdap: RdapSummary;
}

interface Cards {
  dns: Card<DnsSummary>;
  mail: Card<Check[]>;
  reg: Card<Reg>;
  tenant: Card<TenantInfo | null>;
}

const IDLE: Cards = {
  dns: { status: 'idle' },
  mail: { status: 'idle' },
  reg: { status: 'idle' },
  tenant: { status: 'idle' },
};
const LOADING: Cards = {
  dns: { status: 'loading' },
  mail: { status: 'loading' },
  reg: { status: 'loading' },
  tenant: { status: 'loading' },
};

const SAMPLE = 'bercell.com';

async function lookupTenant(domain: string, signal: AbortSignal) {
  try {
    const r = await fetchJson<unknown>(TENANT_PROVIDER, openIdUrl(domain), { signal });
    return { data: parseOpenIdConfig(r.data), ms: r.ms };
  } catch (e) {
    if (e instanceof FetchError && e.kind === 'http' && isNoTenantStatus(e.status))
      return { data: null, ms: 0 };
    throw e;
  }
}

const isRdapNotFound = (e: unknown) => e instanceof FetchError && e.status === 404;

function dnsRows(s: DnsSummary): Pairs {
  return [
    ['A', shortList(s.a, 3)],
    ['AAAA', shortList(s.aaaa, 2)],
    ['MX', shortList(s.mx, 2)],
    ['NS', shortList(s.ns, 4)],
    ['TXT', `${s.txt.length} record${s.txt.length === 1 ? '' : 's'}`],
  ];
}

function regRows(r: Reg): Pairs {
  const rows: Pairs = [];
  if (r.name) rows.push(['Domain', r.name]);
  rows.push(['Registrar', r.rdap.registrar ?? 'Not published']);
  const exp = gradeExpiry(r.rdap.expires, new Date());
  if (r.rdap.expires)
    rows.push(['Expires', `${formatDay(r.rdap.expires)}${exp ? ` (${exp.text})` : ''}`]);
  else rows.push(['Expires', 'Not published by the registry']);
  return rows;
}

function tenantRows(t: TenantInfo | null): Pairs {
  if (!t) return [['Tenant', 'No Microsoft 365 / Entra tenant found']];
  const rows: Pairs = [['Tenant ID', t.tenantId]];
  rows.push([
    'Region',
    t.region ? (t.regionLabel ? `${t.regionLabel} (${t.region})` : t.region) : 'Not published',
  ]);
  if (t.cloudLabel) rows.push(['Cloud', t.cloudLabel]);
  return rows;
}

function mailRows(checks: Check[]): Pairs {
  const rows: Pairs = [['Summary', summaryLine(checks)]];
  const top = topIssue(checks);
  rows.push(['Top issue', top ? `${top.group} ${top.title}: ${top.summary}` : 'None']);
  return rows;
}

function CardBody<T>({
  card,
  onRetry,
  children,
}: {
  card: Card<T>;
  onRetry: () => void;
  children: (data: T) => ComponentChildren;
}) {
  if (card.status === 'loading' || card.status === 'idle') return <Loading label="Checking…" />;
  if (card.status === 'error')
    return (
      <div class="overview-error">
        <LookupError error={card.error} onRetry={onRetry} />
      </div>
    );
  return <>{children(card.data)}</>;
}

function OpenRow({ href, label }: { href: string; label: string }) {
  return (
    <Row
      href={href}
      label={<span class="overview-open">{label}</span>}
      trailing={<ChevronRight size={18} aria-hidden="true" />}
    />
  );
}

export default function OverviewView() {
  const [d, setD] = useParam('d');
  const domain = overviewDomain(d);
  const [target, setTarget] = useState<string | null>(null);
  const [cards, setCards] = useState<Cards>(IDLE);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const resolver = currentResolver();

  const runCard = async <K extends keyof Cards>(
    key: K,
    signal: AbortSignal,
    fn: () => Promise<{
      data: Cards[K] extends Card<infer T> ? T : never;
      ms: number;
      provider: string;
    }>,
  ): Promise<Cards[K]> => {
    let next: Cards[K];
    setCards((c) => ({ ...c, [key]: { status: 'loading' } }));
    try {
      const r = await fn();
      next = { status: 'done', ...r } as Cards[K];
    } catch (e) {
      next = { status: 'error', error: e instanceof Error ? e : new Error(String(e)) } as Cards[K];
    }
    if (!signal.aborted) setCards((c) => ({ ...c, [key]: next }));
    return next;
  };

  const lookup = (input = d) => {
    const dom = overviewDomain(input);
    if (!dom) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const signal = c.signal;
    setTarget(dom);
    setCards(LOADING);
    const provider = RESOLVERS[resolver].name;
    const q = memoQuery(
      async (name, type) => (await dohQuery(name, type, resolver, { signal })).data,
    );
    const timed = async <T,>(p: () => Promise<T>) => {
      const t0 = performance.now();
      const data = await p();
      return { data, ms: Math.round(performance.now() - t0) };
    };
    const dnsP = runCard('dns', signal, async () => ({
      ...(await timed(() => dnsSummary(dom, q))),
      provider,
    }));
    const mailP = runCard('mail', signal, async () => ({
      ...(await timed(() => mailChecks(dom, q))),
      provider,
    }));
    const regP = runCard('reg', signal, async () => {
      const plan = planWhois(dom);
      const candidates = plan.kind === 'domain' ? plan.candidates : [dom];
      let host = RDAP_PROVIDER;
      let ms = 0;
      const found = await firstFound(
        candidates,
        async (name) => {
          const r = await rdapLookup('domain', name, { signal });
          host = registryHost(r.finalUrl);
          ms = r.ms;
          return r.data;
        },
        isRdapNotFound,
      );
      return {
        data: { name: found.name, rdap: found.data },
        ms,
        provider: `${RDAP_PROVIDER} → ${host}`,
      };
    });
    const tenantP = runCard('tenant', signal, async () => ({
      ...(await lookupTenant(dom, signal)),
      provider: TENANT_PROVIDER,
    }));
    void Promise.all([dnsP, mailP, regP, tenantP]).then(([, mail, , tenant]) => {
      if (signal.aborted) return;
      const parts: string[] = [];
      if (mail.status === 'done') parts.push(`Mail ${summaryLine(mail.data)}`);
      if (tenant.status === 'done')
        parts.push(tenant.data ? `Tenant ${tenant.data.region ?? 'found'}` : 'No M365 tenant');
      void recordResult({
        toolId: 'overview',
        title: `Overview ${dom}`,
        summary: parts.join(' · ') || 'Partial results',
        href: `#/overview?d=${encodeURIComponent(dom)}`,
      });
    });
  };

  // Deep links (#/overview?d=…) run immediately.
  useEffect(() => {
    if (d.trim()) lookup();
  }, []);

  const all = [cards.dns, cards.mail, cards.reg, cards.tenant];
  const loading = all.some((c) => c.status === 'loading');
  const allOffline = all.every(
    (c) => c.status === 'error' && c.error instanceof FetchError && c.error.kind === 'offline',
  );
  const links = target ? toolLinks(target) : null;
  const started = cards.dns.status !== 'idle';

  const doc = (): ExportDoc | null => {
    if (!target || !started || loading || allOffline) return null;
    const rows: Pairs = [];
    const sources: string[] = [];
    const add = <T,>(title: string, card: Card<T>, fn: (d: T) => Pairs) => {
      if (card.status === 'done') {
        for (const [k, v] of fn(card.data)) rows.push([`${title} ${k}`, v]);
        if (!sources.includes(card.provider)) sources.push(card.provider);
      } else if (card.status === 'error')
        rows.push([title, `Couldn't check: ${card.error.message}`]);
    };
    add('DNS', cards.dns, dnsRows);
    add('Mail', cards.mail, mailRows);
    add('Registration', cards.reg, regRows);
    add('M365', cards.tenant, tenantRows);
    return {
      title: `Domain overview: ${target}`,
      inputs: [['Domain', target]],
      results: rows,
      provider: sources.join(', '),
    };
  };

  return (
    <ToolScreen
      id="overview"
      actionBar={
        <>
          <ExportButton doc={doc} />
          <button
            type="button"
            class="btn btn-primary"
            disabled={!domain || loading}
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
          label="Domain or email"
          value={d}
          onInput={setD}
          placeholder="example.com"
          type="url"
          inputMode="url"
          onEnter={() => lookup()}
        />
      </Section>

      {!d.trim() && !started && (
        <EmptyState
          icon={<LayoutDashboard size={40} aria-hidden="true" />}
          title="Domain overview"
          text="Key DNS, mail health, registrar and expiry, and the Microsoft 365 tenant in one go. Good first stop for a new client domain."
          sample={SAMPLE}
          onSample={() => {
            setD(SAMPLE);
            lookup(SAMPLE);
          }}
        />
      )}
      {d.trim() && !domain && (
        <p class="section-footer" role="alert">
          Enter a domain (example.com) or an email address.
        </p>
      )}

      {started && target && links && allOffline && (
        <LookupError error={(cards.dns as { error: Error }).error} onRetry={() => lookup()} />
      )}

      {started && target && links && !allOffline && (
        <>
          <Section header={`DNS · ${target}`}>
            <CardBody card={cards.dns} onRetry={() => lookup()}>
              {(s) =>
                s.rcode === 'NXDOMAIN' ? (
                  <div class="row">
                    <StatusPill status="fail" label="NXDOMAIN" fix="The domain does not exist." />
                  </div>
                ) : (
                  dnsRows(s).map(([k, v]) => <ResultRow key={k} label={k} value={v} />)
                )
              }
            </CardBody>
            <OpenRow href={links.dns} label="Open DNS lookup" />
          </Section>

          <Section header="Mail health">
            <CardBody card={cards.mail} onRetry={() => lookup()}>
              {(checks) => {
                const top = topIssue(checks);
                return (
                  <>
                    <div class="row overview-mail">
                      <StatusPill status={worst(checks)} />
                      <span class="t-subhead">{summaryLine(checks)}</span>
                    </div>
                    {top && (
                      <ResultRow
                        label={`Top issue · ${statusWord(top.status)} · ${top.group}`}
                        value={`${top.title}: ${top.summary}`}
                        mono={false}
                      />
                    )}
                  </>
                );
              }}
            </CardBody>
            <OpenRow href={links.mail} label="Open Mail & M365 health" />
          </Section>

          <Section header="Registration">
            <CardBody card={cards.reg} onRetry={() => lookup()}>
              {(r) => {
                const exp = gradeExpiry(r.rdap.expires, new Date());
                return (
                  <>
                    {regRows(r).map(([k, v]) => (
                      <ResultRow key={k} label={k} value={v} mono={k !== 'Registrar'} />
                    ))}
                    {exp && exp.status !== 'ok' && (
                      <div class="row">
                        <StatusPill status={exp.status} label={exp.text} />
                      </div>
                    )}
                  </>
                );
              }}
            </CardBody>
            <OpenRow href={links.whois} label="Open WHOIS (RDAP)" />
          </Section>

          <Section header="Microsoft 365">
            <CardBody card={cards.tenant} onRetry={() => lookup()}>
              {(t) =>
                t ? (
                  tenantRows(t).map(([k, v]) => (
                    <ResultRow key={k} label={k} value={v} mono={k === 'Tenant ID'} />
                  ))
                ) : (
                  <div class="row">
                    <StatusPill
                      status="info"
                      label="No tenant"
                      fix="No Microsoft 365 / Entra tenant found for this domain."
                    />
                  </div>
                )
              }
            </CardBody>
            <OpenRow href={links.tenant} label="Open M365 tenant" />
          </Section>

          {!loading && (
            <ProviderLine
              provider={[
                cards.dns.status === 'done' ? cards.dns.provider : null,
                cards.reg.status === 'done' ? cards.reg.provider : null,
                TENANT_PROVIDER,
              ]
                .filter(Boolean)
                .join(', ')}
              extra="resolver set in Settings"
            />
          )}
        </>
      )}
    </ToolScreen>
  );
}
