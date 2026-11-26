import { useEffect } from 'preact/hooks';
import { RefreshCw } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useAsync } from '../../app/lookup';
import { recordResult } from '../../app/state';
import {
  Section,
  ResultRow,
  Row,
  StatusPill,
  ExportButton,
  ProviderLine,
  LookupError,
  Loading,
} from '../../ui';
import { fetchJson, fetchText } from '../../lib/fetcher';
import { rdapLookup, registryHost } from '../../lib/rdap';
import type { ExportDoc, Pairs } from '../../lib/export';
import {
  IPIFY4_URL,
  IPIFY64_URL,
  PROVIDERS,
  TRACE_URL,
  countryName,
  networkInfo,
  parseIpify,
  parseTrace,
  pickAddresses,
  type Addresses,
  type NetworkInfo,
} from './logic';

type NetResult = { ok: true; info: NetworkInfo; ms: number } | { ok: false; error: string };

interface Outcome {
  addr: Addresses;
  ms: number;
  nets: { family: 'IPv4' | 'IPv6'; ip: string; net: NetResult }[];
}

const settle = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

async function lookupNet(ip: string, signal: AbortSignal): Promise<NetResult> {
  try {
    const r = await rdapLookup('ip', ip, { signal });
    return { ok: true, info: networkInfo(r.data, registryHost(r.finalUrl)), ms: r.ms };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

function netPairs(n: NetworkInfo): Pairs {
  const p: Pairs = [];
  if (n.org) p.push(['ISP / organisation', n.org]);
  if (n.netName) p.push(['Network name', n.netName]);
  p.push(['ASN', n.asn]);
  const c = countryName(n.country);
  if (c) p.push(['Country', c]);
  if (n.range) p.push(['Range', n.range]);
  return p;
}

export default function MyIpView() {
  const { state, run } = useAsync<Outcome>();

  const lookup = () =>
    void run(async (signal) => {
      const t0 = performance.now();
      const traceP = fetchText(PROVIDERS.trace, TRACE_URL, { signal });
      const v64P = fetchJson<unknown>(PROVIDERS.ipify64, IPIFY64_URL, { signal });
      const v4P = fetchJson<unknown>(PROVIDERS.ipify4, IPIFY4_URL, { signal });
      const [trace, v64, v4] = await Promise.all([settle(traceP), settle(v64P), settle(v4P)]);
      if (!trace && !v64 && !v4) {
        // Every source failed: surface the first error (offline, timeout…).
        await traceP;
      }
      const addr = pickAddresses({
        trace: trace ? parseTrace(trace.data) : null,
        ipify64: v64 ? parseIpify(v64.data) : null,
        ipify4: v4 ? parseIpify(v4.data) : null,
      });
      const targets = [
        ...(addr.v4 ? [{ family: 'IPv4' as const, ip: addr.v4.value }] : []),
        ...(addr.v6 ? [{ family: 'IPv6' as const, ip: addr.v6.value }] : []),
      ];
      const nets = await Promise.all(
        targets.map(async (t) => ({ ...t, net: await lookupNet(t.ip, signal) })),
      );
      const out: Outcome = { addr, nets, ms: Math.round(performance.now() - t0) };
      const first = nets.find((n) => n.net.ok)?.net;
      const isp = first?.ok ? (first.info.org ?? first.info.netName) : undefined;
      void recordResult({
        toolId: 'myip',
        title: `My IP ${addr.v4?.value ?? addr.v6?.value ?? 'unknown'}`,
        summary: [isp, `IPv6 ${addr.ipv6Works ? 'yes' : 'no'}`].filter(Boolean).join(' · '),
        href: '#/myip',
      });
      return out;
    });

  // Runs on open; offline shows the offline state straight away.
  useEffect(() => {
    lookup();
  }, []);

  const doc = (): ExportDoc | null => {
    if (state.status !== 'done') return null;
    const { addr, nets } = state.data;
    const rows: Pairs = [
      ['Public IPv4', addr.v4 ? `${addr.v4.value} (${addr.v4.provider})` : 'None'],
      ['Public IPv6', addr.v6 ? `${addr.v6.value} (${addr.v6.provider})` : 'None'],
      ['IPv6 works', addr.ipv6Works ? 'Yes' : 'No'],
    ];
    for (const n of nets) {
      if (n.net.ok)
        rows.push(
          ...netPairs(n.net.info).map(([k, v]): [string, string] => [`${n.family} ${k}`, v]),
          [`${n.family} source`, `RDAP via ${n.net.info.registry}`],
        );
      else rows.push([`${n.family} network`, n.net.error]);
    }
    if (addr.colo)
      rows.push(['Cloudflare edge', `${addr.colo}${addr.loc ? ` (${addr.loc})` : ''}`]);
    return { title: 'My connection', results: rows, provider: 'Cloudflare trace, ipify, RDAP' };
  };

  return (
    <ToolScreen
      id="myip"
      actionBar={
        <>
          <ExportButton doc={doc} />
          <button
            type="button"
            class="btn btn-primary"
            disabled={state.status === 'loading'}
            onClick={lookup}
          >
            <RefreshCw size={18} aria-hidden="true" />
            {state.status === 'loading' ? 'Checking…' : 'Check again'}
          </button>
        </>
      }
    >
      {(state.status === 'loading' || state.status === 'idle') && (
        <Loading label="Asking Cloudflare and ipify…" />
      )}
      {state.status === 'error' && <LookupError error={state.error} onRetry={lookup} />}
      {state.status === 'done' && (
        <>
          <Section
            header="Public addresses"
            footer="What the internet sees for this phone right now. Switch between Wi-Fi and cellular to compare."
          >
            <ResultRow
              label={`IPv4 · ${state.data.addr.v4?.provider ?? 'no answer'}`}
              value={state.data.addr.v4?.value ?? 'None'}
            />
            <ResultRow
              label={`IPv6 · ${state.data.addr.v6?.provider ?? 'no IPv6 address seen'}`}
              value={state.data.addr.v6?.value ?? 'None'}
            />
            <Row
              label="IPv6 works"
              detail={
                state.data.addr.ipv6Works
                  ? 'A dual-stack service saw an IPv6 address.'
                  : 'Only IPv4 came back. The network (or VPN) has no working IPv6.'
              }
              trailing={
                <StatusPill
                  status={state.data.addr.ipv6Works ? 'ok' : 'info'}
                  label={state.data.addr.ipv6Works ? 'Yes' : 'No'}
                />
              }
            />
            {state.data.addr.colo && (
              <ResultRow
                label="Cloudflare edge · Cloudflare trace"
                value={`${state.data.addr.colo}${state.data.addr.loc ? ` · ${state.data.addr.loc}` : ''}`}
              />
            )}
          </Section>
          {state.data.nets.map((n) => (
            <Section
              key={n.family}
              header={`${n.family} network`}
              footer={
                n.net.ok
                  ? `RDAP answered by ${n.net.info.registry} in ${n.net.ms} ms`
                  : 'RDAP lookup failed'
              }
            >
              {n.net.ok ? (
                netPairs(n.net.info).map(([k, v]) => (
                  <ResultRow key={k} label={k} value={v} mono={k === 'Range' || k === 'ASN'} />
                ))
              ) : (
                <ResultRow label="Couldn't look up the network" value={n.net.error} mono={false} />
              )}
            </Section>
          ))}
          <ProviderLine
            provider="Cloudflare trace, ipify and RDAP"
            ms={state.data.ms}
            extra="each row names its source"
          />
        </>
      )}
    </ToolScreen>
  );
}
