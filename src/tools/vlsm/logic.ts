/** VLSM allocator: largest-first, smallest fitting prefix, aligned, no overlap. Pure. */
import { parseIPv4 } from '../../lib/detect';
import { intToIp, ipToInt, parsePrefix, prefixToMask, prefixToMaskInt } from '../subnet/logic';

export interface Requirement {
  name: string;
  hosts: number;
}

export interface Parent {
  /** Network address as an unsigned 32-bit integer. */
  net: number;
  prefix: number;
  cidr: string;
  /** True when the input had host bits set and was moved to its network address. */
  adjusted: boolean;
}

export interface Allocation {
  name: string;
  requested: number;
  prefix: number;
  cidr: string;
  network: string;
  mask: string;
  firstUsable: string;
  lastUsable: string;
  broadcast: string | null;
  usable: number;
  size: number;
  waste: number;
}

export interface Block {
  cidr: string;
  size: number;
}

export interface Plan {
  parent: Parent;
  allocations: Allocation[];
  /** Requirements that didn't fit (empty when ok). */
  unallocated: Requirement[];
  free: Block[];
  freeAddresses: number;
  /** Addresses needed by all requirements (sum of block sizes). */
  needed: number;
  /** Shortest parent prefix that would hold everything, or null if even /0 is too small. */
  minParentPrefix: number | null;
  ok: boolean;
  error?: string;
}

export interface Options {
  /** Allow /31 (2 hosts, RFC 3021) and /32 (1 host). Default true. */
  pointToPoint?: boolean;
}

/** Usable hosts in a prefix (RFC 3021: /31 has 2, /32 has 1). */
export function usableHosts(prefix: number): number {
  if (prefix === 32) return 1;
  if (prefix === 31) return 2;
  return 2 ** (32 - prefix) - 2;
}

/** Smallest subnet (longest prefix) with at least `hosts` usable addresses, or null. */
export function prefixForHosts(hosts: number, opts: Options = {}): number | null {
  if (!Number.isInteger(hosts) || hosts < 1) return null;
  const longest = opts.pointToPoint === false ? 30 : 32;
  for (let p = longest; p >= 0; p--) if (usableHosts(p) >= hosts) return p;
  return null;
}

/** "10.0.0.0/24" or "10.0.0.0 255.255.255.0". Host bits are cleared (adjusted = true). */
export function parseParent(input: string): Parent | null {
  const m = /^\s*(\d{1,3}(?:\.\d{1,3}){3})\s*(?:\/\s*|\s+)(\S+)\s*$/.exec(input);
  if (!m) return null;
  const o = parseIPv4(m[1]!);
  const p = parsePrefix(m[2]!);
  if (!o || p === null) return null;
  const ip = ipToInt(o);
  const net = (ip & prefixToMaskInt(p)) >>> 0;
  return { net, prefix: p, cidr: `${intToIp(net)}/${p}`, adjusted: net !== ip };
}

/** Split [start, end] (inclusive) into the fewest aligned CIDR blocks. */
export function rangeToBlocks(start: number, end: number): Block[] {
  const out: Block[] = [];
  let cur = start;
  while (cur <= end) {
    // Largest power of two that is aligned at cur and fits in the remaining range.
    let size = cur === 0 ? 2 ** 32 : 2 ** Math.min(32, ctz(cur));
    while (cur + size - 1 > end) size /= 2;
    out.push({ cidr: `${intToIp(cur)}/${32 - Math.log2(size)}`, size });
    cur += size;
  }
  return out;
}

/** Count trailing zero bits of an unsigned 32-bit value (32 for 0). */
function ctz(n: number): number {
  let c = 0;
  while (c < 32 && n % 2 ** (c + 1) === 0) c++;
  return c;
}

/** Allocate requirements inside the parent. Requirements with hosts < 1 are ignored. */
export function allocate(parent: Parent, reqs: Requirement[], opts: Options = {}): Plan {
  const size = 2 ** (32 - parent.prefix);
  const end = parent.net + size - 1;
  const valid = reqs
    .map((r, i) => ({ ...r, i, p: prefixForHosts(r.hosts, opts) }))
    .filter((r) => Number.isInteger(r.hosts) && r.hosts >= 1);
  const tooBig = valid.find((r) => r.p === null);
  // Largest first; ties keep the order the user entered them.
  const sorted = [...valid].sort((a, b) => b.hosts - a.hosts || a.i - b.i);
  const needed = sorted.reduce((n, r) => n + (r.p === null ? 2 ** 33 : 2 ** (32 - r.p)), 0);
  let minParentPrefix: number | null = null;
  for (let p = 32; p >= 0; p--)
    if (2 ** (32 - p) >= needed) {
      minParentPrefix = p;
      break;
    }

  const allocations: Allocation[] = [];
  const unallocated: Requirement[] = [];
  let cur = parent.net;
  for (const r of sorted) {
    if (r.p === null) {
      unallocated.push({ name: r.name, hosts: r.hosts });
      continue;
    }
    const blk = 2 ** (32 - r.p);
    // Largest-first keeps cur aligned; align anyway for safety.
    const start = Math.ceil((cur - parent.net) / blk) * blk + parent.net;
    if (r.p < parent.prefix || start + blk - 1 > end) {
      unallocated.push({ name: r.name, hosts: r.hosts });
      continue;
    }
    const last = start + blk - 1;
    const usable = usableHosts(r.p);
    const pp = r.p >= 31;
    allocations.push({
      name: r.name,
      requested: r.hosts,
      prefix: r.p,
      cidr: `${intToIp(start)}/${r.p}`,
      network: intToIp(start),
      mask: prefixToMask(r.p),
      firstUsable: intToIp(pp ? start : start + 1),
      lastUsable: intToIp(pp ? last : last - 1),
      broadcast: pp ? null : intToIp(last),
      usable,
      size: blk,
      waste: usable - r.hosts,
    });
    cur = start + blk;
  }

  const free = cur <= end ? rangeToBlocks(cur, end) : [];
  const freeAddresses = end - cur + 1;
  const ok = unallocated.length === 0;
  let error: string | undefined;
  if (tooBig) {
    error = `${tooBig.name || 'A subnet'} needs ${tooBig.hosts.toLocaleString('en-CA')} hosts, more than any IPv4 subnet can hold.`;
  } else if (!ok) {
    const names = unallocated.map((u) => `${u.name || 'unnamed'} (${u.hosts})`).join(', ');
    error =
      `Doesn't fit in ${parent.cidr} (${size.toLocaleString('en-CA')} addresses): ` +
      `the subnets need ${needed.toLocaleString('en-CA')}. Not allocated: ${names}.` +
      (minParentPrefix !== null ? ` Use a /${minParentPrefix} or larger.` : '');
  }
  return {
    parent,
    allocations,
    unallocated,
    free,
    freeAddresses,
    needed,
    minParentPrefix,
    ok,
    error,
  };
}

/** "Office:50,Voice:20,Mgmt:5" (names may contain spaces; a bare number gets a default name). */
export function parseReqs(s: string): Requirement[] {
  if (!s.trim()) return [];
  return s.split(',').map((part, i) => {
    const idx = part.lastIndexOf(':');
    // Only leading space is dropped so a name being typed ("Guest ") keeps its trailing space.
    const name = (idx === -1 ? '' : part.slice(0, idx)).trimStart();
    const raw = (idx === -1 ? part : part.slice(idx + 1)).trim();
    const hosts = /^\d+$/.test(raw) ? Number(raw) : 0;
    return { name: idx === -1 ? `Subnet ${i + 1}` : name, hosts };
  });
}

/** Inverse of parseReqs; commas and colons in names are replaced so it round-trips. */
export function formatReqs(reqs: Requirement[]): string {
  return reqs.map((r) => `${r.name.replace(/[,:]/g, ' ')}:${r.hosts > 0 ? r.hosts : ''}`).join(',');
}

/** Table text for exports: one line per subnet. */
export function planText(plan: Plan): string {
  const lines = plan.allocations.map(
    (a) =>
      `${a.name.trim() || 'unnamed'}: ${a.cidr} (mask ${a.mask}), hosts ${a.firstUsable}–${a.lastUsable}` +
      `${a.broadcast ? `, broadcast ${a.broadcast}` : ''}, usable ${a.usable.toLocaleString('en-CA')}, ` +
      `requested ${a.requested.toLocaleString('en-CA')}, spare ${a.waste.toLocaleString('en-CA')}`,
  );
  if (plan.free.length)
    lines.push(
      `Free: ${plan.free.map((b) => b.cidr).join(', ')} (${plan.freeAddresses.toLocaleString('en-CA')} addresses)`,
    );
  else lines.push('Free: none');
  if (plan.error) lines.push(`Problem: ${plan.error}`);
  return lines.join('\n');
}
