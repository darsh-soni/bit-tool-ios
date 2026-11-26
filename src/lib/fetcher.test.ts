import { describe, expect, it } from 'vitest';
import { FetchError, fetchJson, fetchText } from './fetcher';

const ok = (body: string, status = 200) =>
  (async () => new Response(body, { status })) as unknown as typeof fetch;

describe('fetcher', () => {
  it('returns data, status, provider and latency', async () => {
    const r = await fetchJson<{ a: number }>('Test', 'https://x.test/', {
      fetchImpl: ok('{"a":1}'),
    });
    expect(r.data).toEqual({ a: 1 });
    expect(r.status).toBe(200);
    expect(r.provider).toBe('Test');
    expect(r.ms).toBeGreaterThanOrEqual(0);
  });

  it('fails fast when offline, naming the provider', async () => {
    await expect(
      fetchText('Cloudflare DNS', 'https://x.test/', { isOnline: () => false, fetchImpl: ok('') }),
    ).rejects.toMatchObject({ kind: 'offline', provider: 'Cloudflare DNS' });
  });

  it('maps HTTP errors', async () => {
    const e = await fetchText('RDAP', 'https://x.test/', { fetchImpl: ok('nope', 404) }).catch(
      (x) => x,
    );
    expect(e).toBeInstanceOf(FetchError);
    expect(e).toMatchObject({ kind: 'http', status: 404 });
    expect(e.message).toContain('RDAP');
  });

  it('maps network errors', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('Load failed');
    }) as unknown as typeof fetch;
    await expect(fetchText('ipify', 'https://x.test/', { fetchImpl })).rejects.toMatchObject({
      kind: 'network',
    });
  });

  it('maps parse errors', async () => {
    await expect(
      fetchJson('Google DNS', 'https://x.test/', { fetchImpl: ok('<html>') }),
    ).rejects.toMatchObject({
      kind: 'parse',
    });
  });

  const hang = ((_url: string, init: RequestInit) =>
    new Promise((_res, rej) => {
      init.signal?.addEventListener('abort', () => rej(new DOMException('Aborted', 'AbortError')));
    })) as unknown as typeof fetch;

  it('times out', async () => {
    await expect(
      fetchText('Slow', 'https://x.test/', { fetchImpl: hang, timeoutMs: 20 }),
    ).rejects.toMatchObject({
      kind: 'timeout',
    });
  });

  it('supports caller abort', async () => {
    const ctrl = new AbortController();
    const p = fetchText('Slow', 'https://x.test/', { fetchImpl: hang, signal: ctrl.signal });
    ctrl.abort();
    await expect(p).rejects.toMatchObject({ kind: 'aborted' });
  });
});
