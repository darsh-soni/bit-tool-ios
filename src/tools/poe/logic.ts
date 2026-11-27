/** PoE budget: switch budget vs devices by class or standard. Pure. */

export type Std = 'af' | 'at' | 'bt3' | 'bt4';
export type Spec = `c${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}` | Std | 'w';

/** Power the PSE (switch port) allocates per class, in watts (IEEE 802.3af/at/bt). */
export const PSE_W = [15.4, 4.0, 7.0, 15.4, 30, 45, 60, 75, 90] as const;
/** Maximum power at the powered device per class, after worst-case cable loss (100 m). */
// verify: PD figures 13 / 3.84 / 6.49 / 13 / 25.5 / 40 / 51 / 62 / 71.3 W (IEEE 802.3bt Table 145-*)
export const PD_W = [13, 3.84, 6.49, 13, 25.5, 40, 51, 62, 71.3] as const;

export const STD: Record<Std, { label: string; short: string; maxClass: number }> = {
  af: { label: '802.3af (PoE, Type 1)', short: '802.3af', maxClass: 3 },
  at: { label: '802.3at (PoE+, Type 2)', short: '802.3at', maxClass: 4 },
  bt3: { label: '802.3bt Type 3 (PoE++)', short: 'bt Type 3', maxClass: 6 },
  bt4: { label: '802.3bt Type 4 (PoE++)', short: 'bt Type 4', maxClass: 8 },
};

export const STDS = Object.keys(STD) as Std[];

export interface Device {
  name: string;
  spec: Spec;
  /** Only for spec "w": watts the device needs (datasheet maximum). */
  watts?: number;
  qty: number;
}

export function isSpec(s: string): s is Spec {
  return /^c[0-8]$/.test(s) || s === 'w' || s in STD;
}

/** Class a spec maps to (a standard maps to its highest class), or null for custom watts. */
export function classOf(spec: Spec): number | null {
  if (spec === 'w') return null;
  if (spec.startsWith('c')) return Number(spec.slice(1));
  return STD[spec as Std].maxClass;
}

export function specLabel(d: Pick<Device, 'spec' | 'watts'>): string {
  if (d.spec === 'w') return `${fmtW(d.watts ?? 0)} custom`;
  const c = classOf(d.spec)!;
  if (d.spec.startsWith('c')) return `Class ${c}`;
  return `${STD[d.spec as Std].short} (class ${c})`;
}

/** Watts the switch budgets per device. Custom watts are used as entered. */
export function pseWatts(d: Device): number {
  const c = classOf(d.spec);
  return c === null ? Math.max(0, d.watts ?? 0) : PSE_W[c]!;
}

/** Watts available at the device per device (null for custom). */
export function pdWatts(d: Device): number | null {
  const c = classOf(d.spec);
  return c === null ? null : PD_W[c]!;
}

/** Lowest port standard that can power a device. */
export function standardFor(d: Device): Std | null {
  const c = classOf(d.spec);
  if (c === null) {
    const w = d.watts ?? 0;
    return STDS.find((s) => PSE_W[STD[s].maxClass]! >= w) ?? null;
  }
  return STDS.find((s) => STD[s].maxClass >= c) ?? null;
}

export interface Line {
  device: Device;
  perDevice: number;
  total: number;
  /** Device needs more than the port standard gives. */
  overPort: boolean;
  needs: Std | null;
}

export interface Budget {
  lines: Line[];
  total: number;
  budget: number;
  headroom: number;
  /** % of budget left (negative when over). */
  headroomPct: number;
  usedPct: number;
  devices: number;
  status: 'ok' | 'warn' | 'fail';
  warnings: string[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function compute(
  budget: number,
  port: Std,
  devices: Device[],
  opts: { ports?: number } = {},
): Budget {
  const portMax = PSE_W[STD[port].maxClass]!;
  const lines: Line[] = devices
    .filter((d) => d.qty > 0)
    .map((d) => {
      const per = pseWatts(d);
      const needs = standardFor(d);
      return {
        device: d,
        perDevice: per,
        total: r1(per * d.qty),
        overPort: per > portMax + 1e-9,
        needs,
      };
    });
  const total = r1(lines.reduce((n, l) => n + l.perDevice * l.device.qty, 0));
  const count = lines.reduce((n, l) => n + l.device.qty, 0);
  const headroom = r1(budget - total);
  const headroomPct = budget > 0 ? r1((headroom / budget) * 100) : 0;
  const usedPct = budget > 0 ? r1((total / budget) * 100) : 0;
  const warnings: string[] = [];
  for (const l of lines.filter((x) => x.overPort)) {
    const n = l.device.name.trim() || 'A device';
    warnings.push(
      l.needs
        ? `${n} needs ${fmtW(l.perDevice)} per port but ${STD[port].short} ports give at most ${fmtW(portMax)}. Needs ${STD[l.needs].label} ports.`
        : `${n} needs ${fmtW(l.perDevice)} per port, more than any PoE standard (90 W).`,
    );
  }
  if (budget > 0 && total > budget)
    warnings.push(
      `Over budget by ${fmtW(total - budget)}. Devices may not power on or may be shut down by priority.`,
    );
  else if (budget > 0 && headroomPct < 20 && total > 0)
    warnings.push(
      'Less than 20% headroom. Leave spare budget for added devices and PSU redundancy.',
    );
  if (opts.ports && count > opts.ports)
    warnings.push(`${count} devices but only ${opts.ports} PoE ports.`);
  const status: Budget['status'] =
    (budget > 0 && total > budget) || lines.some((l) => l.overPort)
      ? 'fail'
      : warnings.length
        ? 'warn'
        : 'ok';
  return {
    lines,
    total,
    budget,
    headroom,
    headroomPct,
    usedPct,
    devices: count,
    status,
    warnings,
  };
}

export function fmtW(w: number): string {
  return `${Math.round(w * 10) / 10} W`;
}

/** "AP:c4:3,Phone:c2:10,Camera:w:12.5:4" */
export function formatDevices(ds: Device[]): string {
  return ds
    .map((d) => {
      const name = d.name.replace(/[,:]/g, ' ');
      return d.spec === 'w' ? `${name}:w:${d.watts ?? ''}:${d.qty}` : `${name}:${d.spec}:${d.qty}`;
    })
    .join(',');
}

export function parseDevices(s: string): Device[] {
  if (!s.trim()) return [];
  return s.split(',').map((part) => {
    const f = part.split(':');
    const name = (f[0] ?? '').trimStart();
    const spec = (f[1] ?? '').trim().toLowerCase();
    const sp: Spec = isSpec(spec) ? spec : 'c4';
    const num = (x: string | undefined) => {
      const n = Number((x ?? '').trim());
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };
    if (sp === 'w') {
      const watts = num(f[2]);
      return { name, spec: sp, watts: watts || undefined, qty: Math.floor(num(f[3] ?? '1')) };
    }
    return { name, spec: sp, qty: Math.floor(num(f[2] ?? '1')) };
  });
}

/** Lines for exports. */
export function budgetText(b: Budget, port: Std): string {
  const rows = b.lines.map(
    (l) =>
      `${l.device.name.trim() || 'Device'}: ${l.device.qty} × ${specLabel(l.device)} = ${fmtW(l.total)}${l.overPort ? ` (needs ${l.needs ? STD[l.needs].short : '>90 W'} port)` : ''}`,
  );
  rows.push(
    `Total at switch: ${fmtW(b.total)} of ${fmtW(b.budget)} (${b.usedPct}%)`,
    `Headroom: ${fmtW(b.headroom)} (${b.headroomPct}%)`,
    `Ports: ${STD[port].label}`,
  );
  for (const w of b.warnings) rows.push(`Warning: ${w}`);
  return rows.join('\n');
}
