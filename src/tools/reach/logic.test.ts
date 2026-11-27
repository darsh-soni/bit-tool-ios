import { describe, expect, it, vi } from 'vitest';
import {
  BUILT_IN_LISTS,
  ProbeAborted,
  customListId,
  exportRows,
  parseCustomListId,
  parseHostList,
  probe,
  runPool,
  summarise,
  validateHost,
  type ProbeResult,
} from './logic';

describe('built-in lists', () => {
  it('are valid, unique, public host names with a source', () => {
    const ids = new Set<string>();
    for (const l of BUILT_IN_LISTS) {
      expect(ids.has(l.id)).toBe(false);
      ids.add(l.id);
      expect(l.source).toMatch(/^https:\/\//);
      expect(l.hosts.length).toBeGreaterThan(0);
      expect(new Set(l.hosts).size).toBe(l.hosts.length);
      for (const h of l.hosts) expect(validateHost(h)).toEqual({ ok: true, host: h });
    }
    expect([...ids]).toEqual(['m365', 'teams', 'datto', 'addigy', 'inky']);
  });
});

describe('validateHost', () => {
  it('accepts host names, strips scheme and trailing slash, lower-cases', () => {
    expect(validateHost(' Login.MicrosoftOnline.com ')).toEqual({
      ok: true,
      host: 'login.microsoftonline.com',
    });
    expect(validateHost('https://www.example.com/')).toEqual({ ok: true, host: 'www.example.com' });
  });
  it('rejects paths, ports, wildcards, IPs and junk', () => {
    expect(validateHost('example.com/path')).toMatchObject({ ok: false, error: /no paths/ });
    expect(validateHost('https://example.com/a?b')).toMatchObject({ ok: false });
    expect(validateHost('example.com:8443')).toMatchObject({ ok: false, error: /443/ });
    expect(validateHost('*.sharepoint.com')).toMatchObject({ ok: false, error: /Wildcard/ });
    expect(validateHost('192.0.2.1')).toMatchObject({ ok: false, error: /host name/ });
    expect(validateHost('2001:db8::1')).toMatchObject({ ok: false });
    expect(validateHost('intranet')).toMatchObject({ ok: false });
    expect(validateHost('')).toMatchObject({ ok: false });
  });
});

describe('parseHostList', () => {
  it('splits lines, commas and spaces, dedupes and reports errors', () => {
    const r = parseHostList('a.example.com\nb.example.com, A.example.com\n\n bad/path  *.x.com');
    expect(r.hosts).toEqual(['a.example.com', 'b.example.com']);
    expect(r.errors.map((e) => e.line)).toEqual(['bad/path', '*.x.com']);
  });
});

describe('probe', () => {
  let t = 0;
  const now = () => t;

  it('opaque response = reachable, with latency and no-cors options', async () => {
    t = 0;
    const fetchImpl = vi.fn(async () => {
      t = 42;
      return new Response(null, { status: 200 });
    });
    const r = await probe('www.example.com', { fetchImpl: fetchImpl as typeof fetch, now });
    expect(r).toEqual({ host: 'www.example.com', status: 'ok', ms: 42 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://www.example.com/');
    expect(init).toMatchObject({ mode: 'no-cors', cache: 'no-store', credentials: 'omit' });
  });

  it('TypeError = blocked', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Load failed');
    });
    const r = await probe('blocked.example.com', { fetchImpl: fetchImpl as typeof fetch });
    expect(r.status).toBe('blocked');
  });

  it('times out', async () => {
    const fetchImpl = ((_u: string, init: RequestInit) =>
      new Promise((_, reject) => {
        init.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
      })) as unknown as typeof fetch;
    const r = await probe('slow.example.com', { fetchImpl, timeoutMs: 20 });
    expect(r).toMatchObject({ status: 'timeout', error: /No answer/ });
  });

  it('cancelling the run throws ProbeAborted', async () => {
    const ctrl = new AbortController();
    const fetchImpl = ((_u: string, init: RequestInit) =>
      new Promise((_, reject) => {
        init.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
      })) as unknown as typeof fetch;
    const p = probe('x.example.com', { fetchImpl, signal: ctrl.signal, timeoutMs: 5000 });
    ctrl.abort();
    await expect(p).rejects.toBeInstanceOf(ProbeAborted);
  });
});

describe('runPool', () => {
  it('limits concurrency and keeps order', async () => {
    let active = 0;
    let peak = 0;
    const seen: number[] = [];
    const out = await runPool(
      [5, 1, 4, 2, 3, 6, 7, 8, 9],
      3,
      async (n) => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, n));
        active--;
        return n * 10;
      },
      (_r, i) => seen.push(i),
    );
    expect(peak).toBeLessThanOrEqual(3);
    expect(out).toEqual([50, 10, 40, 20, 30, 60, 70, 80, 90]);
    expect(seen.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('handles empty input', async () => {
    expect(await runPool([], 6, async () => 1)).toEqual([]);
  });
});

describe('summary and export', () => {
  const results: ProbeResult[] = [
    { host: 'a.example.com', status: 'ok', ms: 30 },
    { host: 'b.example.com', status: 'blocked', ms: 5, error: 'Blocked' },
    { host: 'c.example.com', status: 'timeout', ms: 8000, error: 'No answer within 8 s' },
  ];
  it('summarises', () => {
    expect(summarise(results)).toEqual({ reachable: 1, total: 3, text: '1/3 reachable' });
  });
  it('exports', () => {
    expect(exportRows(results)).toEqual([
      ['a.example.com', 'Reachable (HTTPS 443, 30 ms)'],
      ['b.example.com', 'BLOCKED: Blocked'],
      ['c.example.com', 'TIMEOUT: No answer within 8 s'],
    ]);
  });
  it('custom list ids', () => {
    expect(customListId(7)).toBe('c7');
    expect(parseCustomListId('c7')).toBe(7);
    expect(parseCustomListId('m365')).toBeNull();
  });
});
