import { useEffect } from 'preact/hooks';
import { Plug, Plus, Trash } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import type { ExportDoc } from '../../lib/export';
import { EmptyState, ExportButton, InputRow, ResultRow, Section, StatusPill } from '../../ui';
import {
  PSE_W,
  STD,
  STDS,
  budgetText,
  compute,
  fmtW,
  formatDevices,
  parseDevices,
  pdWatts,
  specLabel,
  type Device,
  type Spec,
  type Std,
} from './logic';
import './style.css';

const BUDGETS = ['65', '124', '195', '370', '740'];
const SAMPLE = { b: '370', port: 'at', dev: 'AP:c4:3,Phone:c2:10,Camera:w:12.5:4' };

const SPEC_OPTIONS: { value: Spec; label: string }[] = [
  ...Array.from({ length: 9 }, (_, c) => ({
    value: `c${c}` as Spec,
    label: `Class ${c} (${PSE_W[c]} W)`,
  })),
  ...STDS.map((s) => ({
    value: s as Spec,
    label: `${STD[s].short} max (class ${STD[s].maxClass})`,
  })),
  { value: 'w', label: 'Custom watts' },
];

const num = (s: string) => {
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export default function PoeView() {
  const [b, setB] = useParam('b');
  const [portP] = useParam('port');
  const [portsP, setPorts] = useParam('ports');
  const [dev] = useParam('dev');

  const port: Std = (STDS as string[]).includes(portP) ? (portP as Std) : 'at';
  const devices = parseDevices(dev);
  const budget = num(b);
  const ports = Math.floor(num(portsP)) || undefined;
  const res = compute(budget, port, devices, { ports });
  const hasInput = budget > 0 || devices.length > 0;

  const setDevices = (next: Device[]) =>
    updateParams({ dev: next.length ? formatDevices(next) : undefined });
  const edit = (i: number, patch: Partial<Device>) =>
    setDevices(devices.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const add = () => {
    setDevices([...devices, { name: '', spec: port === 'af' ? 'c3' : 'c4', qty: 1 }]);
    setTimeout(() => {
      const els = document.querySelectorAll<HTMLInputElement>('.poe-name');
      els[els.length - 1]?.focus();
    }, 50);
  };

  useEffect(() => {
    if (!budget || !res.lines.length) return;
    const t = setTimeout(() => {
      void recordResult({
        toolId: 'poe',
        title: `PoE ${fmtW(res.total)} of ${fmtW(budget)}`,
        summary: `${res.devices} devices, headroom ${res.headroomPct}%`,
        href: `#/poe?b=${budget}&port=${port}&dev=${encodeURIComponent(dev)}`,
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [budget, port, dev]);

  const doc = (): ExportDoc | null =>
    res.lines.length
      ? {
          title: 'PoE budget',
          inputs: [
            ['Switch PoE budget', budget ? fmtW(budget) : 'not set'],
            ['Port standard', STD[port].label],
            ...(ports ? ([['PoE ports', String(ports)]] as [string, string][]) : []),
          ],
          results: budgetText(res, port),
          notes:
            'Class figures are what the switch reserves per port (IEEE PSE output). Switches that allocate by LLDP or actual draw may use less.',
        }
      : null;

  const meterPct = Math.min(100, Math.max(0, res.usedPct));

  return (
    <ToolScreen
      id="poe"
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" onClick={add}>
            <Plus size={18} aria-hidden="true" /> Add device
          </button>
          <ExportButton doc={doc} primary />
        </>
      }
    >
      <Section header="Switch">
        <InputRow
          label="PoE budget (W)"
          value={b}
          onInput={setB}
          placeholder="e.g. 370"
          inputMode="decimal"
          paste={false}
          enterKeyHint="done"
        />
        <div class="chips pad poe-chips" role="group" aria-label="Common budgets">
          {BUDGETS.map((x) => (
            <button
              key={x}
              type="button"
              class="chip"
              aria-pressed={b === x}
              onClick={() => setB(x)}
            >
              {x} W
            </button>
          ))}
        </div>
        <div class="input-row">
          <label class="input-label" for="poe-port">
            Port standard
          </label>
          <select
            id="poe-port"
            class="input"
            value={port}
            onChange={(e) => updateParams({ port: (e.currentTarget as HTMLSelectElement).value })}
          >
            {STDS.map((s) => (
              <option key={s} value={s}>
                {STD[s].label}, up to {PSE_W[STD[s].maxClass]} W
              </option>
            ))}
          </select>
        </div>
        <InputRow
          label="PoE ports (optional)"
          value={portsP}
          onInput={setPorts}
          placeholder="e.g. 24"
          inputMode="numeric"
          paste={false}
          enterKeyHint="done"
        />
      </Section>

      {!hasInput && (
        <EmptyState
          icon={<Plug size={40} aria-hidden="true" />}
          title="PoE budget"
          text="Enter the switch's PoE budget and add devices by class, standard or watts. Works offline."
          sample="370 W, 3 APs, 10 phones, 4 cameras"
          onSample={() => updateParams(SAMPLE)}
        />
      )}

      {(devices.length > 0 || hasInput) && (
        <Section header="Devices" footer="Quantity × the watts the switch reserves per device.">
          {devices.map((d, i) => (
            <div class="poe-dev" key={i}>
              <div class="poe-dev-line">
                <label class="visually-hidden" for={`poe-name-${i}`}>
                  Device {i + 1} name
                </label>
                <input
                  id={`poe-name-${i}`}
                  class="input poe-name"
                  value={d.name}
                  placeholder={`Device ${i + 1}`}
                  autocomplete="off"
                  onInput={(e) => edit(i, { name: (e.currentTarget as HTMLInputElement).value })}
                />
                <label class="visually-hidden" for={`poe-qty-${i}`}>
                  Device {i + 1} quantity
                </label>
                <input
                  id={`poe-qty-${i}`}
                  class="input mono poe-qty"
                  value={d.qty ? String(d.qty) : ''}
                  placeholder="Qty"
                  inputMode="numeric"
                  autocomplete="off"
                  onInput={(e) =>
                    edit(i, {
                      qty: Math.min(
                        999,
                        Number((e.currentTarget as HTMLInputElement).value.replace(/\D/g, '')) || 0,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={`Remove ${d.name.trim() || `device ${i + 1}`}`}
                  onClick={() => setDevices(devices.filter((_, j) => j !== i))}
                >
                  <Trash size={20} aria-hidden="true" />
                </button>
              </div>
              <div class="poe-dev-line">
                <label class="visually-hidden" for={`poe-spec-${i}`}>
                  Device {i + 1} class or standard
                </label>
                <select
                  id={`poe-spec-${i}`}
                  class="input"
                  value={d.spec}
                  onChange={(e) =>
                    edit(i, { spec: (e.currentTarget as HTMLSelectElement).value as Spec })
                  }
                >
                  {SPEC_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {d.spec === 'w' && (
                  <>
                    <label class="visually-hidden" for={`poe-w-${i}`}>
                      Device {i + 1} watts
                    </label>
                    <input
                      id={`poe-w-${i}`}
                      class="input mono poe-qty"
                      value={d.watts !== undefined ? String(d.watts) : ''}
                      placeholder="W"
                      inputMode="decimal"
                      autocomplete="off"
                      onInput={(e) => {
                        const v = (e.currentTarget as HTMLInputElement).value;
                        edit(i, { watts: v.trim() ? num(v) : undefined });
                      }}
                    />
                  </>
                )}
              </div>
              {res.lines.find((l) => l.device === d)?.overPort && (
                <p class="t-footnote poe-dev-warn">
                  <StatusPill
                    status="fail"
                    label="Port too small"
                    fix={`Needs ${fmtW(res.lines.find((l) => l.device === d)!.perDevice)}; ${STD[port].short} ports give ${fmtW(PSE_W[STD[port].maxClass]!)}.`}
                  />
                </p>
              )}
            </div>
          ))}
          <button type="button" class="row poe-add" onClick={add}>
            <Plus size={20} aria-hidden="true" /> Add device
          </button>
        </Section>
      )}

      {res.lines.length > 0 && (
        <>
          <Section header="Budget">
            <div class="pad stack">
              <StatusPill
                status={res.status}
                label={
                  res.status === 'fail'
                    ? 'Problem'
                    : res.status === 'warn'
                      ? 'Check'
                      : budget
                        ? 'Within budget'
                        : 'Total'
                }
                fix={
                  budget
                    ? `${fmtW(res.total)} of ${fmtW(budget)} used (${res.usedPct}%)`
                    : 'Enter the switch budget to see headroom.'
                }
              />
              {budget > 0 && (
                <div
                  class={`poe-meter poe-meter-${res.status}`}
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={meterPct}
                  aria-label="Budget used"
                >
                  <span style={{ width: `${meterPct}%` }} />
                </div>
              )}
            </div>
            <ResultRow label="Total at switch" value={fmtW(res.total)} />
            {budget > 0 && (
              <ResultRow label="Headroom" value={`${fmtW(res.headroom)} (${res.headroomPct}%)`} />
            )}
            <ResultRow label="Devices" value={String(res.devices)} />
          </Section>
          {res.warnings.length > 0 && (
            <div class="card notice poe-card stack" role="alert">
              {res.warnings.map((w) => (
                <StatusPill
                  key={w}
                  status={res.status === 'fail' ? 'fail' : 'warn'}
                  label="Warning"
                  fix={w}
                />
              ))}
            </div>
          )}
          <Section
            header="Per device type"
            footer="Class figures are the IEEE power the switch reserves per port. At the device, after up to 100 m of cable, less is available (shown as “device”). Switches that allocate by LLDP or actual draw may reserve less."
          >
            {res.lines.map((l, i) => {
              const pd = pdWatts(l.device);
              return (
                <ResultRow
                  key={i}
                  label={`${l.device.name.trim() || 'Device'} · ${l.device.qty} × ${specLabel(l.device)}${pd ? ` (device ${fmtW(pd)})` : ''}`}
                  value={fmtW(l.total)}
                />
              );
            })}
          </Section>
        </>
      )}
    </ToolScreen>
  );
}
