import { describe, expect, it } from 'vitest';
import { ENDPOINTS, formatReport, probe, summarise } from './logic';

const ep = ENDPOINTS[0]!;
const resp = (body: string, status = 200) =>
  (async () => new Response(body, { status })) as unknown as typeof fetch;

describe('diagnostics probe', () => {
  it('OK when readable', async () => {
    const r = await probe(ep, { fetchImpl: resp('{"Status":0,\n "Answer": []}') });
    expect(r).toMatchObject({
      verdict: 'ok',
      reachable: true,
      cors: true,
      status: 200,
      sample: '{"Status":0, "Answer": []}',
    });
  });

  it('Warn with the status when the service answers an error', async () => {
    const r = await probe(ep, { fetchImpl: resp('err', 429) });
    expect(r).toMatchObject({ verdict: 'warn', reachable: true, cors: true, status: 429 });
  });

  it('reachable but not CORS-readable when only no-cors works', async () => {
    const fetchImpl = (async (_u: string, init?: RequestInit) => {
      if (init?.mode === 'no-cors') return new Response(null, { status: 200 });
      throw new TypeError('Load failed');
    }) as unknown as typeof fetch;
    const r = await probe(ep, { fetchImpl });
    expect(r).toMatchObject({ verdict: 'warn', reachable: true, cors: false });
    expect(r.note).toContain('CORS');
  });

  it('unreachable when both fail', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('Load failed');
    }) as unknown as typeof fetch;
    expect(await probe(ep, { fetchImpl })).toMatchObject({ verdict: 'fail', reachable: false });
  });

  it('offline short-circuits', async () => {
    expect(await probe(ep, { isOnline: () => false, fetchImpl: resp('') })).toMatchObject({
      verdict: 'offline',
    });
  });

  it('every endpoint is HTTPS and unique', () => {
    expect(new Set(ENDPOINTS.map((e) => e.id)).size).toBe(ENDPOINTS.length);
    for (const e of ENDPOINTS) expect(e.url.startsWith('https://')).toBe(true);
  });
});

describe('report', () => {
  it('lists every endpoint and device fact', () => {
    const text = formatReport(
      [
        {
          id: 'cf-doh',
          verdict: 'ok',
          reachable: true,
          cors: true,
          status: 200,
          ms: 42,
          sample: 'x',
        },
      ],
      { Standalone: 'yes' },
      { app: 'BIT Pocket', version: '0.1.0', at: new Date('2026-11-26T12:00:00Z') },
    );
    expect(text).toContain('[OK] reachable=yes cors=yes status=200 latency=42ms');
    expect(text).toContain('- DNS-over-HTTPS (Google): not run');
    expect(text).toContain('- Standalone: yes');
    expect(
      summarise([
        { id: 'a', verdict: 'ok', reachable: true, cors: true },
        { id: 'b', verdict: 'fail', reachable: false, cors: null },
      ]),
    ).toBe('1/2 services OK');
  });
});
