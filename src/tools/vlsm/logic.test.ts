import { describe, expect, it } from 'vitest';
import { ipToInt } from '../subnet/logic';
import {
  allocate,
  formatReqs,
  parseParent,
  parseReqs,
  planText,
  prefixForHosts,
  rangeToBlocks,
  usableHosts,
  type Requirement,
} from './logic';

const P = (s: string) => {
  const p = parseParent(s);
  if (!p) throw new Error(`bad parent ${s}`);
  return p;
};
const toInt = (ip: string) => ipToInt(ip.split('.').map(Number));

describe('usableHosts / prefixForHosts', () => {
  it('usable per prefix', () => {
    expect(usableHosts(32)).toBe(1);
    expect(usableHosts(31)).toBe(2);
    expect(usableHosts(30)).toBe(2);
    expect(usableHosts(24)).toBe(254);
    expect(usableHosts(0)).toBe(2 ** 32 - 2);
  });
  it('1 host → /32, 2 hosts → /31 (RFC 3021)', () => {
    expect(prefixForHosts(1)).toBe(32);
    expect(prefixForHosts(2)).toBe(31);
    expect(prefixForHosts(3)).toBe(29);
  });
  it('without /31 and /32, 1 and 2 hosts → /30', () => {
    expect(prefixForHosts(1, { pointToPoint: false })).toBe(30);
    expect(prefixForHosts(2, { pointToPoint: false })).toBe(30);
    expect(prefixForHosts(3, { pointToPoint: false })).toBe(29);
  });
  it('exact fits and one over', () => {
    for (let p = 1; p <= 29; p++) {
      const u = 2 ** (32 - p) - 2;
      expect(prefixForHosts(u)).toBe(p);
      if (p > 1) expect(prefixForHosts(u + 1)).toBe(p - 1);
    }
    expect(prefixForHosts(6)).toBe(29);
    expect(prefixForHosts(7)).toBe(28);
    expect(prefixForHosts(254)).toBe(24);
    expect(prefixForHosts(255)).toBe(23);
  });
  it('invalid', () => {
    expect(prefixForHosts(0)).toBeNull();
    expect(prefixForHosts(-3)).toBeNull();
    expect(prefixForHosts(2.5)).toBeNull();
    expect(prefixForHosts(2 ** 32)).toBeNull();
    expect(prefixForHosts(2 ** 32 - 2)).toBe(0);
  });
});

describe('parseParent', () => {
  it('CIDR and dotted mask', () => {
    expect(parseParent('10.0.0.0/24')).toEqual({
      net: toInt('10.0.0.0'),
      prefix: 24,
      cidr: '10.0.0.0/24',
      adjusted: false,
    });
    expect(parseParent('192.0.2.0 255.255.255.128')?.cidr).toBe('192.0.2.0/25');
    expect(parseParent(' 198.51.100.0 / 23 ')?.cidr).toBe('198.51.100.0/23');
  });
  it('clears host bits', () => {
    expect(parseParent('10.0.0.77/24')).toMatchObject({ cidr: '10.0.0.0/24', adjusted: true });
  });
  it('rejects junk', () => {
    expect(parseParent('10.0.0.0')).toBeNull();
    expect(parseParent('10.0.0.0/33')).toBeNull();
    expect(parseParent('2001:db8::/48')).toBeNull();
    expect(parseParent('')).toBeNull();
  });
});

describe('rangeToBlocks', () => {
  it('whole aligned range is one block', () => {
    expect(rangeToBlocks(toInt('10.0.0.0'), toInt('10.0.0.255'))).toEqual([
      { cidr: '10.0.0.0/24', size: 256 },
    ]);
  });
  it('splits unaligned remainder', () => {
    expect(rangeToBlocks(toInt('10.0.0.96'), toInt('10.0.0.255')).map((b) => b.cidr)).toEqual([
      '10.0.0.96/27',
      '10.0.0.128/25',
    ]);
    expect(rangeToBlocks(toInt('10.0.0.1'), toInt('10.0.0.6')).map((b) => b.cidr)).toEqual([
      '10.0.0.1/32',
      '10.0.0.2/31',
      '10.0.0.4/31',
      '10.0.0.6/32',
    ]);
  });
  it('entire IPv4 space', () => {
    expect(rangeToBlocks(0, 2 ** 32 - 1)).toEqual([{ cidr: '0.0.0.0/0', size: 2 ** 32 }]);
  });
  it('top of the space', () => {
    expect(rangeToBlocks(toInt('255.255.255.254'), 2 ** 32 - 1)).toEqual([
      { cidr: '255.255.255.254/31', size: 2 },
    ]);
  });
});

describe('allocate', () => {
  it('the deep-link example', () => {
    const plan = allocate(P('10.0.0.0/24'), parseReqs('Office:50,Voice:20,Mgmt:5'));
    expect(plan.ok).toBe(true);
    expect(plan.allocations.map((a) => [a.name, a.cidr, a.usable, a.waste])).toEqual([
      ['Office', '10.0.0.0/26', 62, 12],
      ['Voice', '10.0.0.64/27', 30, 10],
      ['Mgmt', '10.0.0.96/29', 6, 1],
    ]);
    const office = plan.allocations[0]!;
    expect(office).toMatchObject({
      mask: '255.255.255.192',
      firstUsable: '10.0.0.1',
      lastUsable: '10.0.0.62',
      broadcast: '10.0.0.63',
      requested: 50,
      size: 64,
    });
    expect(plan.free.map((b) => b.cidr)).toEqual([
      '10.0.0.104/29',
      '10.0.0.112/28',
      '10.0.0.128/25',
    ]);
    expect(plan.freeAddresses).toBe(152);
    expect(plan.needed).toBe(104);
    expect(plan.minParentPrefix).toBe(25);
  });

  it('sorts largest first, ties keep input order', () => {
    const plan = allocate(P('192.0.2.0/24'), [
      { name: 'A', hosts: 10 },
      { name: 'B', hosts: 100 },
      { name: 'C', hosts: 10 },
    ]);
    expect(plan.allocations.map((a) => `${a.name} ${a.cidr}`)).toEqual([
      'B 192.0.2.0/25',
      'A 192.0.2.128/28',
      'C 192.0.2.144/28',
    ]);
  });

  it('/31 and /32 needs of 2 and 1 hosts', () => {
    const plan = allocate(P('192.0.2.0/29'), [
      { name: 'Loopback', hosts: 1 },
      { name: 'Link', hosts: 2 },
    ]);
    expect(plan.ok).toBe(true);
    const [link, lo] = plan.allocations;
    expect(link).toMatchObject({
      cidr: '192.0.2.0/31',
      firstUsable: '192.0.2.0',
      lastUsable: '192.0.2.1',
      broadcast: null,
      usable: 2,
      waste: 0,
    });
    expect(lo).toMatchObject({
      cidr: '192.0.2.2/32',
      firstUsable: '192.0.2.2',
      lastUsable: '192.0.2.2',
      broadcast: null,
      usable: 1,
      waste: 0,
    });
    expect(plan.free.map((b) => b.cidr)).toEqual(['192.0.2.3/32', '192.0.2.4/30']);
  });

  it('without point-to-point, 2 hosts get a /30', () => {
    const plan = allocate(P('192.0.2.0/29'), [{ name: 'Link', hosts: 2 }], {
      pointToPoint: false,
    });
    expect(plan.allocations[0]).toMatchObject({ cidr: '192.0.2.0/30', broadcast: '192.0.2.3' });
  });

  it('exact fit fills the parent with nothing free', () => {
    const plan = allocate(P('198.51.100.0/24'), [
      { name: 'A', hosts: 126 },
      { name: 'B', hosts: 62 },
      { name: 'C', hosts: 30 },
      { name: 'D', hosts: 14 },
      { name: 'E', hosts: 6 },
      { name: 'F', hosts: 2 },
      { name: 'G', hosts: 2 },
      { name: 'H', hosts: 2 },
      { name: 'I', hosts: 2 },
    ]);
    expect(plan.ok).toBe(true);
    expect(plan.free).toEqual([]);
    expect(plan.freeAddresses).toBe(0);
    expect(plan.allocations.at(-1)!.cidr).toBe('198.51.100.254/31');
  });

  it('a single subnet the size of the parent', () => {
    const plan = allocate(P('10.1.0.0/24'), [{ name: 'All', hosts: 254 }]);
    expect(plan.ok).toBe(true);
    expect(plan.allocations[0]!.cidr).toBe('10.1.0.0/24');
  });

  it('/32 parent holds exactly one host', () => {
    expect(allocate(P('192.0.2.9/32'), [{ name: 'h', hosts: 1 }]).ok).toBe(true);
    const bad = allocate(P('192.0.2.9/32'), [{ name: 'h', hosts: 2 }]);
    expect(bad.ok).toBe(false);
    expect(bad.minParentPrefix).toBe(31);
  });

  it('overflow by one address reports what does not fit', () => {
    const plan = allocate(P('10.0.0.0/24'), [
      { name: 'Big', hosts: 200 },
      { name: 'Small', hosts: 1 },
      { name: 'Huge', hosts: 255 },
    ]);
    expect(plan.ok).toBe(false);
    // Huge (needs /23) can't fit at all; Big takes the /24; Small has no room left.
    expect(plan.unallocated.map((u) => u.name)).toEqual(['Huge', 'Small']);
    expect(plan.allocations.map((a) => a.cidr)).toEqual(['10.0.0.0/24']);
    expect(plan.error).toMatch(/Doesn't fit in 10\.0\.0\.0\/24/);
    expect(plan.error).toMatch(/Use a \/22 or larger/);
  });

  it('overflow after partial allocation', () => {
    const plan = allocate(P('10.0.0.0/25'), [
      { name: 'A', hosts: 60 },
      { name: 'B', hosts: 60 },
      { name: 'C', hosts: 1 },
    ]);
    expect(plan.ok).toBe(false);
    expect(plan.allocations.map((a) => a.name)).toEqual(['A', 'B']);
    expect(plan.unallocated).toEqual([{ name: 'C', hosts: 1 }]);
    expect(plan.minParentPrefix).toBe(24);
  });

  it('a requirement larger than IPv4', () => {
    const plan = allocate(P('10.0.0.0/8'), [{ name: 'Galaxy', hosts: 2 ** 32 }]);
    expect(plan.ok).toBe(false);
    expect(plan.error).toMatch(/more than any IPv4 subnet/);
    expect(plan.minParentPrefix).toBeNull();
  });

  it('ignores rows with no host count', () => {
    const plan = allocate(P('10.0.0.0/24'), [
      { name: 'Blank', hosts: 0 },
      { name: 'A', hosts: 10 },
    ]);
    expect(plan.ok).toBe(true);
    expect(plan.allocations).toHaveLength(1);
  });

  it('empty requirement list leaves the parent free', () => {
    const plan = allocate(P('10.0.0.0/16'), []);
    expect(plan.ok).toBe(true);
    expect(plan.free).toEqual([{ cidr: '10.0.0.0/16', size: 65536 }]);
  });

  it('randomised: aligned, inside the parent, no overlap, smallest prefix, fits iff needed ≤ size', () => {
    let seed = 42;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let t = 0; t < 400; t++) {
      const pp = 16 + rnd(15);
      const base = (rnd(256) << 24) >>> 0;
      const parent = P(`${[base >>> 24, 0, 0, 0].join('.')}/${pp}`);
      const reqs: Requirement[] = Array.from({ length: 1 + rnd(8) }, (_, i) => ({
        name: `R${i}`,
        hosts: 1 + rnd(2 ** (32 - pp) / (1 + rnd(4))),
      }));
      const plan = allocate(parent, reqs);
      const size = 2 ** (32 - pp);
      expect(plan.ok).toBe(plan.needed <= size);
      const spans: [number, number][] = [];
      for (const a of plan.allocations) {
        const start = toInt(a.network);
        expect(start % a.size).toBe(0);
        expect(start).toBeGreaterThanOrEqual(parent.net);
        expect(start + a.size).toBeLessThanOrEqual(parent.net + size);
        expect(a.prefix).toBe(prefixForHosts(a.requested));
        expect(a.usable).toBeGreaterThanOrEqual(a.requested);
        spans.push([start, start + a.size - 1]);
      }
      spans.sort((x, y) => x[0] - y[0]);
      for (let i = 1; i < spans.length; i++) expect(spans[i]![0]).toBeGreaterThan(spans[i - 1]![1]);
      const used = plan.allocations.reduce((n, a) => n + a.size, 0);
      expect(used + plan.freeAddresses).toBe(size);
      expect(plan.free.reduce((n, b) => n + b.size, 0)).toBe(plan.freeAddresses);
      expect(plan.allocations.length + plan.unallocated.length).toBe(reqs.length);
    }
  });
});

describe('parseReqs / formatReqs', () => {
  it('parses names with spaces and bare numbers', () => {
    expect(parseReqs('Office:50, Guest Wi-Fi : 120,30')).toEqual([
      { name: 'Office', hosts: 50 },
      { name: 'Guest Wi-Fi ', hosts: 120 },
      { name: 'Subnet 3', hosts: 30 },
    ]);
  });
  it('keeps a trailing space while a name is typed', () => {
    expect(parseReqs(formatReqs([{ name: 'Guest ', hosts: 0 }]))).toEqual([
      { name: 'Guest ', hosts: 0 },
    ]);
  });
  it('bad counts become 0, blank stays empty', () => {
    expect(parseReqs('A:x,B:')).toEqual([
      { name: 'A', hosts: 0 },
      { name: 'B', hosts: 0 },
    ]);
    expect(parseReqs('  ')).toEqual([]);
  });
  it('round-trips and strips separators from names', () => {
    const r = [
      { name: 'Office', hosts: 50 },
      { name: 'a,b:c', hosts: 2 },
      { name: '', hosts: 0 },
    ];
    expect(formatReqs(r)).toBe('Office:50,a b c:2,:');
    expect(parseReqs(formatReqs(r))).toEqual([
      { name: 'Office', hosts: 50 },
      { name: 'a b c', hosts: 2 },
      { name: '', hosts: 0 },
    ]);
  });
});

describe('planText', () => {
  it('lists subnets, free space and problems', () => {
    const text = planText(allocate(P('10.0.0.0/24'), parseReqs('Office:50,Voice:20,Mgmt:5')));
    expect(text.split('\n')[0]).toBe(
      'Office: 10.0.0.0/26 (mask 255.255.255.192), hosts 10.0.0.1–10.0.0.62, broadcast 10.0.0.63, usable 62, requested 50, spare 12',
    );
    expect(text).toMatch(
      /Free: 10\.0\.0\.104\/29, 10\.0\.0\.112\/28, 10\.0\.0\.128\/25 \(152 addresses\)/,
    );
    const bad = planText(allocate(P('10.0.0.0/30'), parseReqs('A:10')));
    expect(bad).toMatch(/Problem: Doesn't fit/);
  });
});
