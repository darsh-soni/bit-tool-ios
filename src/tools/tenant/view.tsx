import { useEffect } from 'preact/hooks';
import { Building, Play } from 'lucide-preact';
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
import { FetchError, fetchJson } from '../../lib/fetcher';
import type { ExportDoc, Pairs } from '../../lib/export';
import {
  PROVIDER,
  isNoTenantStatus,
  openIdUrl,
  parseDomainInput,
  parseOpenIdConfig,
  parseRealm,
  realmUrl,
  type RealmInfo,
  type TenantInfo,
} from './logic';

interface Outcome {
  domain: string;
  tenant: TenantInfo | null;
  realm: RealmInfo | null;
  ms: number;
}

const SAMPLE = 'bercell.com';

async function lookupTenant(domain: string, signal: AbortSignal): Promise<Outcome> {
  // Realm info is a bonus: Microsoft doesn't send CORS headers for it, so it usually fails
  // from a browser. Never let it fail the tool.
  const realmP = fetchJson<unknown>(PROVIDER, realmUrl(domain), { signal })
    .then((r) => parseRealm(r.data))
    .catch(() => null);
  let tenant: TenantInfo | null = null;
  let ms = 0;
  try {
    const r = await fetchJson<unknown>(PROVIDER, openIdUrl(domain), { signal });
    ms = r.ms;
    tenant = parseOpenIdConfig(r.data);
  } catch (e) {
    if (!(e instanceof FetchError && e.kind === 'http' && isNoTenantStatus(e.status))) throw e;
  }
  return { domain, tenant, realm: await realmP, ms };
}

function tenantRows(t: TenantInfo): Pairs {
  const rows: Pairs = [['Tenant ID', t.tenantId]];
  if (t.region) rows.push(['Region', t.regionLabel ? `${t.regionLabel} (${t.region})` : t.region]);
  if (t.subScope)
    rows.push(['Sub-scope', t.subScopeLabel ? `${t.subScopeLabel} (${t.subScope})` : t.subScope]);
  if (t.cloudInstance)
    rows.push(['Cloud', t.cloudLabel ? `${t.cloudLabel} (${t.cloudInstance})` : t.cloudInstance]);
  return rows;
}

function realmRows(r: RealmInfo): Pairs {
  const rows: Pairs = [['Namespace', `${r.namespaceType}: ${r.meaning}`]];
  if (r.brandName) rows.push(['Organization name', r.brandName]);
  if (r.idpHost) rows.push(['Identity provider', r.idpHost]);
  return rows;
}

export default function TenantView() {
  const [d, setD] = useParam('d');
  const domain = parseDomainInput(d);
  const { state, run } = useAsync<Outcome>();

  const lookup = (input = d) => {
    const dom = parseDomainInput(input);
    if (!dom) return;
    void run(async (signal) => {
      const out = await lookupTenant(dom, signal);
      void recordResult({
        toolId: 'tenant',
        title: dom,
        summary: out.tenant
          ? `Tenant ${out.tenant.tenantId.slice(0, 8)}…${out.tenant.region ? ` · ${out.tenant.region}` : ''}`
          : 'No Microsoft 365 tenant',
        href: `#/tenant?d=${encodeURIComponent(dom)}`,
      });
      return out;
    });
  };

  // Deep links (#/tenant?d=…) run immediately.
  useEffect(() => {
    if (d.trim()) lookup();
  }, []);

  const doc = (): ExportDoc | null => {
    if (state.status !== 'done') return null;
    const o = state.data;
    const rows: Pairs = o.tenant
      ? tenantRows(o.tenant)
      : [['Tenant', 'No Microsoft 365 / Entra tenant found']];
    if (o.realm) rows.push(...realmRows(o.realm));
    return {
      title: `Microsoft tenant: ${o.domain}`,
      inputs: [['Domain', o.domain]],
      results: rows,
      provider: PROVIDER,
    };
  };

  return (
    <ToolScreen
      id="tenant"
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
            {state.status === 'loading' ? 'Looking up…' : 'Look up'}
          </button>
        </>
      }
    >
      <Section>
        <InputRow
          label="Domain or email"
          value={d}
          onInput={setD}
          placeholder="example.com or user@example.com"
          type="url"
          inputMode="email"
          onEnter={() => lookup()}
        />
      </Section>

      {!d.trim() && state.status === 'idle' && (
        <EmptyState
          icon={<Building size={40} aria-hidden="true" />}
          title="Microsoft 365 tenant"
          text="Find the Entra tenant ID, region and cloud for a domain. Live lookup."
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
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <LookupError error={state.error} onRetry={() => lookup()} />}
      {state.status === 'done' && (
        <>
          {state.data.tenant ? (
            <Section header={`Tenant · ${state.data.domain}`}>
              {tenantRows(state.data.tenant).map(([label, value]) => (
                <ResultRow key={label} label={label} value={value} mono={label === 'Tenant ID'} />
              ))}
            </Section>
          ) : (
            <Section header={state.data.domain}>
              <div class="row">
                <StatusPill
                  status="info"
                  label="No tenant"
                  fix="No Microsoft 365 / Entra tenant found for this domain. It may not use Microsoft 365, or the domain isn't verified in a tenant."
                />
              </div>
            </Section>
          )}

          <Section
            header="Sign-in (realm)"
            footer={
              state.data.realm
                ? undefined
                : "Realm info (managed or federated) isn't available from a browser: Microsoft doesn't allow it cross-site. Check it on a computer at login.microsoftonline.com/getuserrealm.srf?login=user@domain&json=1."
            }
          >
            {state.data.realm ? (
              realmRows(state.data.realm).map(([label, value]) => (
                <ResultRow
                  key={label}
                  label={label}
                  value={value}
                  mono={label === 'Identity provider'}
                />
              ))
            ) : (
              <div class="row">
                <StatusPill status="info" label="Not available from a browser" />
              </div>
            )}
          </Section>
          <ProviderLine provider={PROVIDER} ms={state.data.ms || undefined} />
        </>
      )}
    </ToolScreen>
  );
}
