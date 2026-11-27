import { useEffect } from 'preact/hooks';
import { Plus, Split, Trash } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import type { ExportDoc } from '../../lib/export';
import {
  EmptyState,
  ExportButton,
  InputRow,
  ResultRow,
  Section,
  StatusPill,
  SwitchRow,
} from '../../ui';
import { allocate, formatReqs, parseParent, parseReqs, planText, type Requirement } from './logic';
import './style.css';

const SAMPLE_NET = '10.0.0.0/24';
const SAMPLE_REQ = 'Office:50,Voice:20,Mgmt:5';
const n = (x: number) => x.toLocaleString('en-CA');

export default function VlsmView() {
  const [net] = useParam('net');
  const [req] = useParam('req');
  const [p2p] = useParam('p2p');
  const pointToPoint = p2p !== '0';

  const reqs = parseReqs(req);
  const parent = parseParent(net);
  const active = reqs.filter((r) => r.hosts > 0);
  const plan = parent ? allocate(parent, reqs, { pointToPoint }) : null;

  const setReqs = (next: Requirement[]) =>
    updateParams({ req: next.length ? formatReqs(next) : undefined });
  const edit = (i: number, patch: Partial<Requirement>) =>
    setReqs(reqs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = () => {
    setReqs([...reqs, { name: '', hosts: 0 }]);
    setTimeout(() => {
      const els = document.querySelectorAll<HTMLInputElement>('.vlsm-name');
      els[els.length - 1]?.focus();
    }, 50);
  };

  useEffect(() => {
    if (!plan?.ok || !plan.allocations.length) return;
    const t = setTimeout(() => {
      void recordResult({
        toolId: 'vlsm',
        title: `${plan.parent.cidr} → ${plan.allocations.length} subnets`,
        summary: `${n(plan.freeAddresses)} addresses free`,
        href: `#/vlsm?net=${encodeURIComponent(plan.parent.cidr)}&req=${encodeURIComponent(req)}`,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [plan?.parent.cidr, req, pointToPoint]);

  const doc = (): ExportDoc | null =>
    plan && plan.allocations.length
      ? {
          title: `VLSM plan ${plan.parent.cidr}`,
          inputs: [
            ['Parent network', plan.parent.cidr],
            [
              'Requirements',
              active.map((r) => `${r.name.trim() || 'unnamed'} ${n(r.hosts)}`).join(', '),
            ],
            ...(pointToPoint ? [] : ([['/31 and /32', 'not used']] as [string, string][])),
          ],
          results: planText(plan),
        }
      : null;

  const empty = !net.trim() && !req.trim();

  return (
    <ToolScreen
      id="vlsm"
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" onClick={add}>
            <Plus size={18} aria-hidden="true" /> Add subnet
          </button>
          <ExportButton doc={doc} primary />
        </>
      }
    >
      <Section>
        <InputRow
          label="Parent network"
          value={net}
          onInput={(v) => updateParams({ net: v || undefined })}
          placeholder="10.0.0.0/24"
          inputMode="decimal"
          enterKeyHint="done"
        />
        <SwitchRow
          label="Use /31 and /32"
          detail="2-host links get a /31 (RFC 3021), single hosts a /32. Off: they get a /30."
          checked={pointToPoint}
          onChange={(v) => updateParams({ p2p: v ? undefined : '0' })}
        />
      </Section>
      {net.trim() && !parent && (
        <p class="section-footer" role="alert">
          Enter the parent as a network with a prefix or mask, e.g. 10.0.0.0/24.
        </p>
      )}
      {parent?.adjusted && <p class="section-footer">Host bits cleared: using {parent.cidr}.</p>}

      {empty ? (
        <EmptyState
          icon={<Split size={40} aria-hidden="true" />}
          title="VLSM planner"
          text="Give a parent network and the hosts each subnet needs. Largest subnets are placed first, each the smallest size that fits. Works offline."
          sample={`${SAMPLE_NET} · ${SAMPLE_REQ.replace(/,/g, ', ')}`}
          onSample={() => updateParams({ net: SAMPLE_NET, req: SAMPLE_REQ, p2p: undefined })}
        />
      ) : (
        <Section
          header="Subnets needed"
          footer={reqs.length ? 'Hosts = usable addresses the subnet must hold.' : undefined}
        >
          {reqs.map((r, i) => (
            <div class="row vlsm-req" key={i}>
              <label class="visually-hidden" for={`vlsm-name-${i}`}>
                Subnet {i + 1} name
              </label>
              <input
                id={`vlsm-name-${i}`}
                class="input vlsm-name"
                value={r.name}
                placeholder={`Subnet ${i + 1}`}
                autocomplete="off"
                enterKeyHint="next"
                onInput={(e) => edit(i, { name: (e.currentTarget as HTMLInputElement).value })}
              />
              <label class="visually-hidden" for={`vlsm-hosts-${i}`}>
                Subnet {i + 1} hosts
              </label>
              <input
                id={`vlsm-hosts-${i}`}
                class="input mono vlsm-hosts"
                value={r.hosts > 0 ? String(r.hosts) : ''}
                placeholder="Hosts"
                inputMode="numeric"
                autocomplete="off"
                enterKeyHint="done"
                onInput={(e) => {
                  const v = (e.currentTarget as HTMLInputElement).value.replace(/\D/g, '');
                  edit(i, { hosts: v ? Math.min(Number(v), 2 ** 32) : 0 });
                }}
              />
              <button
                type="button"
                class="icon-btn"
                aria-label={`Remove ${r.name || `subnet ${i + 1}`}`}
                onClick={() => setReqs(reqs.filter((_, j) => j !== i))}
              >
                <Trash size={20} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button type="button" class="row vlsm-add" onClick={add}>
            <Plus size={20} aria-hidden="true" /> Add subnet
          </button>
        </Section>
      )}

      {plan && plan.error && (
        <div class="card notice vlsm-card" role="alert">
          <StatusPill status="fail" label="Doesn't fit" />
          <p class="t-subhead">{plan.error}</p>
        </div>
      )}

      {plan && plan.allocations.length > 0 && (
        <>
          <Section
            header={`Plan · ${plan.parent.cidr}`}
            footer={`Needs ${n(plan.needed)} of ${n(2 ** (32 - plan.parent.prefix))} addresses${
              plan.minParentPrefix !== null ? ` (fits in a /${plan.minParentPrefix})` : ''
            }. Tap a row to copy.`}
          >
            {plan.allocations.map((a) => (
              <ResultRow
                key={a.cidr}
                label={`${a.name.trim() || 'unnamed'} · ${n(a.requested)} needed, ${n(a.usable)} usable`}
                value={a.cidr}
              />
            ))}
          </Section>
          {plan.allocations.map((a) => (
            <Section key={a.cidr} header={`${a.name.trim() || 'unnamed'} · ${a.cidr}`}>
              <ResultRow label="Network / prefix" value={`${a.network} /${a.prefix}`} />
              <ResultRow label="Subnet mask" value={a.mask} />
              <ResultRow label="Usable range" value={`${a.firstUsable} – ${a.lastUsable}`} />
              <ResultRow
                label="Broadcast"
                value={a.broadcast ?? (a.prefix === 31 ? 'none (/31 link)' : 'none (/32 host)')}
              />
              <ResultRow
                label="Usable / requested / spare"
                value={`${n(a.usable)} / ${n(a.requested)} / ${n(a.waste)}`}
              />
            </Section>
          ))}
        </>
      )}

      {plan && (plan.allocations.length > 0 || active.length === 0) && (
        <Section
          header="Free space"
          footer={
            plan.free.length
              ? `${n(plan.freeAddresses)} addresses left, as the largest aligned blocks.`
              : undefined
          }
        >
          {plan.free.length ? (
            plan.free.map((b) => (
              <ResultRow key={b.cidr} label={`${n(b.size)} addresses`} value={b.cidr} />
            ))
          ) : (
            <div class="row muted">None: the parent network is full.</div>
          )}
        </Section>
      )}
    </ToolScreen>
  );
}
