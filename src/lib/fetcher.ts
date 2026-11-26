/**
 * The one network wrapper every live lookup goes through: 8 s timeout, abort support,
 * offline detection, and errors that name the provider.
 */
export const DEFAULT_TIMEOUT_MS = 8000;

export type FetchErrorKind = 'offline' | 'timeout' | 'aborted' | 'network' | 'http' | 'parse';

export class FetchError extends Error {
  constructor(
    public readonly kind: FetchErrorKind,
    public readonly provider: string,
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'FetchError';
  }
}

export interface FetchOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** For tests. */
  fetchImpl?: typeof fetch;
  /** For tests. Defaults to navigator.onLine. */
  isOnline?: () => boolean;
}

export interface FetchResult<T> {
  data: T;
  status: number;
  ms: number;
  provider: string;
  url: string;
  /** After redirects (RDAP redirects to the owning registry). */
  finalUrl: string;
}

const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

async function request(provider: string, url: string, opts: FetchOptions): Promise<Response> {
  if (!(opts.isOnline ?? online)()) {
    throw new FetchError('offline', provider, `You're offline, so ${provider} can't be reached.`);
  }
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  if (opts.signal) {
    if (opts.signal.aborted) ctrl.abort();
    else opts.signal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, {
      signal: ctrl.signal,
      headers: opts.headers,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) {
      throw new FetchError(
        'http',
        provider,
        `${provider} answered HTTP ${res.status}.`,
        res.status,
      );
    }
    return res;
  } catch (e) {
    if (e instanceof FetchError) throw e;
    if (timedOut) {
      throw new FetchError(
        'timeout',
        provider,
        `${provider} didn't answer within ${Math.round((opts.timeoutMs ?? DEFAULT_TIMEOUT_MS) / 1000)} s.`,
      );
    }
    if (ctrl.signal.aborted)
      throw new FetchError('aborted', provider, `Request to ${provider} cancelled.`);
    throw new FetchError(
      'network',
      provider,
      `Couldn't reach ${provider} (network error, or the response was blocked by CORS).`,
    );
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchText(
  provider: string,
  url: string,
  opts: FetchOptions = {},
): Promise<FetchResult<string>> {
  const t0 = performance.now();
  const res = await request(provider, url, opts);
  let data: string;
  try {
    data = await res.text();
  } catch {
    throw new FetchError('network', provider, `${provider}'s response was cut off.`);
  }
  return {
    data,
    status: res.status,
    ms: Math.round(performance.now() - t0),
    provider,
    url,
    finalUrl: res.url || url,
  };
}

export async function fetchJson<T>(
  provider: string,
  url: string,
  opts: FetchOptions = {},
): Promise<FetchResult<T>> {
  const r = await fetchText(provider, url, opts);
  try {
    return { ...r, data: JSON.parse(r.data) as T };
  } catch {
    throw new FetchError('parse', provider, `${provider} sent a response that isn't valid JSON.`);
  }
}
