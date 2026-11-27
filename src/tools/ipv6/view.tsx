import { useEffect } from 'preact/hooks';
import { Binary, RefreshCw } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import type { ExportDoc, Pairs } from '../../lib/export';
import { EmptyState, ExportButton, InputRow, ResultRow, Section, SegmentedControl } from '../../ui';
import {
  classify,
  compress,
  eui64,
  expand,
  groupBinary,
  interfaceId,
  parse6,
  prefixInfo,
  randomGlobalId,
  reverseName,
  ulaFromGlobalId,
} from './logic';
import './style.css';

type Mode = 'inspect' | 'eui' | 'ula';

const SAMPLE = '2001:db8:abcd:12::1/64';
const SAMPLE_MAC = '34:56:78:9a:bc:de';

const newGlobalId = () => randomGlobalId((a) => crypto.getRandomValues(a));

export default function Ipv6View() {
  const [m] = useParam('m');
  const mode: Mode = m === 'eui' || m === 'ula' ? m : 'inspect';
  return (
    <>
      {mode === 'inspect' && <Inspect mode={mode} />}
      {mode === 'eui' && <Eui mode={mode} />}
      {mode === 'ula' && <UlaGen mode={mode} />}
    </>
  );
}

function ModeSwitch({ mode }: { mode: Mode }) {
  return (
    <div class="pad">
      <SegmentedControl
        label="Mode"
        value={mode}
        onChange={(v) => updateParams({ m: v === 'inspect' ? undefined : v })}
        options={[
          { value: 'inspect', label: 'Address' },
          { value: 'eui', label: 'EUI-64' },
          { value: 'ula', label: 'ULA' },
        ]}
      />
    </div>
  );
}

// ---------- Inspect ----------

function Inspect({ mode }: { mode: Mode }) {
  const [q, setQ] = useParam('q');
  const p = parse6(q);
  const g = p?.groups;
  const info = g ? classify(g) : null;
  const pre = g && p?.prefix !== null && p?.prefix !== undefined ? prefixInfo(g, p.prefix) : null;
  const iid = g ? interfaceId(g) : null;

  const pairs: Pairs = g
    ? [
        ['Compressed (RFC 5952)', compress(g)],
        ['Expanded', expand(g)],
        ['Type', info!.type],
        ...(info!.block ? ([['Block', info!.block]] as Pairs) : []),
        ...info!.extra,
        ...(p!.zone ? ([['Zone', p!.zone]] as Pairs) : []),
        ...(pre
          ? ([
              ['Prefix', pre.cidr],
              ['First address', pre.first],
              ['Last address', pre.last],
              ['Addresses', pre.size],
            ] as Pairs)
          : []),
        ['Interface ID (last 64 bits)', iid!.iid],
        ...(iid!.mac ? ([['MAC (from EUI-64)', iid!.mac]] as Pairs) : []),
        ['Reverse DNS name', reverseName(g)],
        ...(pre && p!.prefix! % 4 === 0 && p!.prefix! > 0
          ? ([['Reverse zone', reverseName(g, p!.prefix)]] as Pairs)
          : []),
      ]
    : [];

  useEffect(() => {
    if (!g) return;
    const t = setTimeout(() => {
      void recordResult({
        toolId: 'ipv6',
        title: compress(g) + (p?.prefix !== null ? `/${p!.prefix}` : ''),
        summary: info!.type,
        href: `#/ipv6?q=${encodeURIComponent(q.trim())}`,
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [g ? expand(g) : '', p?.prefix]);

  const doc = (): ExportDoc | null =>
    g ? { title: `IPv6 ${compress(g)}`, inputs: [['Input', q.trim()]], results: pairs } : null;

  return (
    <ToolScreen id="ipv6" actionBar={<ExportButton doc={doc} primary />}>
      <ModeSwitch mode={mode} />
      <Section>
        <InputRow
          label="IPv6 address or prefix"
          value={q}
          onInput={setQ}
          placeholder="2001:db8::1 or 2001:db8::/48"
          enterKeyHint="done"
        />
      </Section>
      {!q.trim() && (
        <EmptyState
          icon={<Binary size={40} aria-hidden="true" />}
          title="IPv6 helper"
          text="Expand and compress, address type, reverse name, binary. Also EUI-64 from a MAC and a ULA generator. Works offline."
          sample={SAMPLE}
          onSample={() => setQ(SAMPLE)}
        />
      )}
      {q.trim() && !p && (
        <p class="section-footer" role="alert">
          That isn't an IPv6 address. Use hex groups separated by colons, with :: once at most, and
          an optional /prefix.
        </p>
      )}
      {g && info && (
        <>
          <Section header="Address" footer={info.note}>
            {pairs.map(([label, value]) => (
              <ResultRow
                key={label}
                label={label}
                value={value}
                mono={!['Type', 'Scope', 'Flags', 'Group'].includes(label)}
              />
            ))}
          </Section>
          <Section
            header="Binary"
            footer={
              p?.prefix !== null && p?.prefix !== undefined
                ? `Bits 1–${p.prefix} are the prefix (bold); the rest identify the host.`
                : 'Each group is 16 bits; the first 64 are usually the network, the last 64 the interface.'
            }
          >
            {g.map((x, i) => (
              <div class="row ipv6-bin" key={i}>
                <span class="mono ipv6-hex">{x.toString(16).padStart(4, '0')}</span>
                <span class="mono ipv6-bits" aria-label={`Group ${i + 1} bits`}>
                  <BitRun bits={groupBinary(x)} start={i * 16} prefix={p?.prefix ?? null} />
                </span>
              </div>
            ))}
          </Section>
        </>
      )}
    </ToolScreen>
  );
}

function BitRun({ bits, start, prefix }: { bits: string; start: number; prefix: number | null }) {
  const chunks = [bits.slice(0, 4), bits.slice(4, 8), bits.slice(8, 12), bits.slice(12)];
  return (
    <>
      {chunks.map((c, ci) => (
        <span key={ci} class="ipv6-nibble">
          {c.split('').map((b, bi) => {
            const n = start + ci * 4 + bi;
            const inPrefix = prefix !== null && n < prefix;
            return (
              <span key={bi} class={inPrefix ? 'ipv6-pbit' : undefined}>
                {b}
              </span>
            );
          })}
        </span>
      ))}
    </>
  );
}

// ---------- EUI-64 ----------

function Eui({ mode }: { mode: Mode }) {
  const [mac, setMac] = useParam('mac');
  const [pfx, setPfx] = useParam('pfx');
  const r = mac.trim() ? eui64(mac, pfx.trim() || 'fe80::/64') : null;
  const pairs: Pairs = r
    ? [
        ['MAC', r.mac],
        ['Interface ID', r.iid],
        ...(r.address
          ? ([['Address', r.address]] as Pairs)
          : ([['Address', 'enter a valid IPv6 prefix']] as Pairs)),
      ]
    : [];
  const doc = (): ExportDoc | null =>
    r
      ? {
          title: `EUI-64 for ${r.mac}`,
          inputs: [
            ['MAC', mac.trim()],
            ['Prefix', pfx.trim() || 'fe80::/64'],
          ],
          results: pairs,
        }
      : null;
  return (
    <ToolScreen id="ipv6" actionBar={<ExportButton doc={doc} primary />}>
      <ModeSwitch mode={mode} />
      <Section>
        <InputRow
          label="MAC address"
          value={mac}
          onInput={setMac}
          placeholder="34:56:78:9a:bc:de"
          enterKeyHint="next"
        />
        <InputRow
          label="Prefix (/64)"
          value={pfx}
          onInput={setPfx}
          placeholder="fe80::/64 (link-local)"
          enterKeyHint="done"
        />
      </Section>
      {!mac.trim() && (
        <EmptyState
          title="EUI-64 from a MAC"
          text="Flips the universal/local bit and inserts ff:fe in the middle (RFC 4291). Leave the prefix empty for the link-local address."
          sample={SAMPLE_MAC}
          onSample={() => setMac(SAMPLE_MAC)}
        />
      )}
      {mac.trim() && !r && (
        <p class="section-footer" role="alert">
          That isn't a MAC address (aa:bb:cc:dd:ee:ff, aa-bb-…, aabb.ccdd.eeff or 12 hex digits).
        </p>
      )}
      {r && (
        <Section
          header="Result"
          footer={
            r.prefixWarning ??
            'Most current devices use random (privacy) or stable-opaque interface IDs instead of EUI-64, so their real address may differ.'
          }
        >
          {pairs.map(([label, value]) => (
            <ResultRow key={label} label={label} value={value} />
          ))}
        </Section>
      )}
    </ToolScreen>
  );
}

// ---------- ULA ----------

function UlaGen({ mode }: { mode: Mode }) {
  const [gid] = useParam('g');
  const ula = ulaFromGlobalId(gid, 8);
  const regen = () => updateParams({ g: newGlobalId() });

  useEffect(() => {
    if (!ula) regen();
  }, []);

  const doc = (): ExportDoc | null =>
    ula
      ? {
          title: `ULA ${ula.prefix}`,
          results: [
            ['Prefix', ula.prefix],
            ['Global ID', ula.globalId],
            ...ula.subnets.map((s, i) => [`Subnet ${i}`, s] as [string, string]),
          ],
          notes: 'Random 40-bit global ID per RFC 4193.',
        }
      : null;

  return (
    <ToolScreen
      id="ipv6"
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" onClick={regen}>
            <RefreshCw size={18} aria-hidden="true" /> New
          </button>
          <ExportButton doc={doc} primary />
        </>
      }
    >
      <ModeSwitch mode={mode} />
      {ula && (
        <>
          <Section
            header="Unique local prefix"
            footer="A random 40-bit global ID (RFC 4193) makes clashes unlikely when sites or VPNs are joined later. Not routed on the internet."
          >
            <ResultRow label="Prefix (/48)" value={ula.prefix} />
            <ResultRow label="Global ID" value={ula.globalId} />
          </Section>
          <Section
            header="Suggested /64 subnets"
            footer="65,536 /64s fit in the /48. A common habit: make the 4th group match the VLAN, e.g. …:10::/64 for VLAN 10."
          >
            {ula.subnets.map((s, i) => (
              <ResultRow key={s} label={`Subnet ${i}`} value={s} />
            ))}
          </Section>
        </>
      )}
    </ToolScreen>
  );
}
