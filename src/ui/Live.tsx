import { RefreshCw, WifiOff, CircleX } from 'lucide-preact';
import { FetchError } from '../lib/fetcher';

/** "Answered by Cloudflare DNS in 42 ms" — every live tool shows its provider. */
export function ProviderLine({
  provider,
  ms,
  extra,
}: {
  provider: string;
  ms?: number;
  extra?: string;
}) {
  return (
    <p class="section-footer" data-testid="provider">
      Answered by {provider}
      {ms !== undefined ? ` in ${ms} ms` : ''}
      {extra ? ` · ${extra}` : ''}
    </p>
  );
}

/** Error / offline state for live lookups, with a retry. */
export function LookupError({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const offline = error instanceof FetchError && error.kind === 'offline';
  return (
    <div class="card notice" role="alert" style={{ marginTop: '16px' }}>
      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
        <span class={offline ? 'muted' : ''} style={{ color: offline ? undefined : 'var(--fail)' }}>
          {offline ? (
            <WifiOff size={22} aria-hidden="true" />
          ) : (
            <CircleX size={22} aria-hidden="true" />
          )}
        </span>
        <div style={{ flex: 1 }}>
          <div class="t-headline">{offline ? 'Offline' : 'Lookup failed'}</div>
          <div class="t-subhead muted">
            {error.message}
            {offline ? ' This is a live lookup; it needs a connection.' : ''}
          </div>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          class="btn btn-secondary btn-small"
          style={{ marginTop: '10px' }}
          onClick={onRetry}
        >
          <RefreshCw size={16} aria-hidden="true" /> Try again
        </button>
      )}
    </div>
  );
}

/** Small inline spinner row for loading states. */
export function Loading({ label = 'Looking up…' }: { label?: string }) {
  return (
    <p class="section-footer loading" role="status" aria-live="polite">
      <span class="spinner" aria-hidden="true" /> {label}
    </p>
  );
}
