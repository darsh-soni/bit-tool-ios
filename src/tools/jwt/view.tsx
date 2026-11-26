import { useEffect, useState } from 'preact/hooks';
import { Eraser, FileKey, ShieldExclamationPoint } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import {
  Section,
  InputRow,
  ResultRow,
  EmptyState,
  StatusPill,
  ExportButton,
  CopyIcon,
  useCopied,
  type Status,
} from '../../ui';
import type { ExportDoc, Pairs } from '../../lib/export';
import { claimRows, decodeJwt, sampleJwt, timeRows, tokenState, type TokenState } from './logic';
import './style.css';

const STATE_STATUS: Record<TokenState['kind'], Status> = {
  valid: 'ok',
  expired: 'fail',
  'not-yet': 'warn',
  'no-exp': 'info',
};

function JsonBlock({ label, json }: { label: string; json: string }) {
  const [copied, copy] = useCopied();
  return (
    <Section header={label}>
      <div class="jwt-block-head">
        <button
          type="button"
          class={`btn btn-secondary btn-small${copied ? ' copied' : ''}`}
          onClick={() => copy(json, true)}
          aria-label={`Copy ${label} JSON`}
        >
          <CopyIcon size={18} /> Copy
        </button>
      </div>
      <pre class="mono jwt-json">{json}</pre>
    </Section>
  );
}

export default function JwtView() {
  // Tokens are sensitive: keep them in memory only. A deep link / Paste & detect `q` is read
  // once and then removed from the URL so it doesn't linger in history.
  const [q] = useParam('q');
  const [token, setToken] = useState(q);
  useEffect(() => {
    if (q) {
      setToken(q);
      updateParams({ q: undefined });
    }
  }, [q]);

  // Re-render every 30 s so "valid for …" stays current.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const result = token.trim() ? decodeJwt(token) : null;
  const jwt = result?.ok ? result.jwt : null;
  const state = jwt ? tokenState(jwt.payload, now) : null;
  const times = jwt ? timeRows(jwt.payload, now) : [];
  const claims = jwt ? claimRows(jwt.payload) : [];

  const doc = (): ExportDoc | null => {
    if (!jwt || !state) return null;
    const rows: Pairs = [
      ['Algorithm', jwt.alg],
      ['Status', state.label],
      ['Signature', 'NOT verified (decoded offline)'],
      ...times.map((t): [string, string] => [`${t.key} (UTC)`, `${t.utc} (${t.relative})`]),
      ...claims
        .filter((c) => !times.some((t) => t.key === c.key))
        .map((c): [string, string] => [c.key, c.value]),
    ];
    return { title: 'JWT decoded', results: rows, notes: jwt.warnings.join(' ') };
  };

  return (
    <ToolScreen
      id="jwt"
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-secondary"
            disabled={!token}
            onClick={() => setToken('')}
          >
            <Eraser size={18} aria-hidden="true" />
            Clear
          </button>
          <ExportButton doc={doc} primary sensitive />
        </>
      }
    >
      <Section footer="Decoded on this device only. The token isn't saved or sent anywhere.">
        <InputRow
          label="Token (JWT)"
          value={token}
          onInput={setToken}
          placeholder="eyJhbGciOi… (a leading “Bearer ” is fine)"
          multiline
        />
      </Section>

      {!token.trim() && (
        <EmptyState
          icon={<FileKey size={40} aria-hidden="true" />}
          title="JWT decoder"
          text="Paste an access or ID token to see its claims and expiry. Works offline."
          sample="a sample token"
          onSample={() => setToken(sampleJwt(Date.now()))}
        />
      )}
      {result && !result.ok && (
        <p class="section-footer" role="alert">
          {result.error}
        </p>
      )}

      {jwt && state && (
        <>
          {jwt.warnings.map((w) => (
            <div key={w} class="card jwt-warning" role="alert">
              <StatusPill status="warn" />
              <span class="t-subhead">{w}</span>
            </div>
          ))}
          <Section
            header="Status"
            footer="The signature is NOT verified: there are no keys here and this works offline. Don't treat a decoded token as proof of anything."
          >
            <div class="row">
              <StatusPill status={STATE_STATUS[state.kind]} label={state.label} />
            </div>
            <div class="row">
              <ShieldExclamationPoint size={20} aria-hidden="true" class="muted" />
              <span class="row-main t-subhead">
                Algorithm <span class="mono">{jwt.alg}</span> · signature not verified
              </span>
            </div>
          </Section>

          {times.length > 0 && (
            <Section header="Times">
              {times.map((t) => (
                <ResultRow
                  key={t.key}
                  label={`${t.key} · ${t.relative}`}
                  value={`${t.local} · ${t.utc}`}
                />
              ))}
            </Section>
          )}

          <Section header="Claims" footer="Tap a claim to copy its value.">
            {claims.map((c) => (
              <ResultRow
                key={c.key}
                label={c.meaning ? `${c.key} · ${c.meaning}` : c.key}
                value={c.value}
                sensitive
              />
            ))}
          </Section>

          <JsonBlock label="Header" json={jwt.headerJson} />
          <JsonBlock label="Payload" json={jwt.payloadJson} />
          <Section header="Signature (raw, not verified)">
            <ResultRow label="Base64url" value={jwt.signature || '(empty)'} sensitive />
          </Section>
        </>
      )}
    </ToolScreen>
  );
}
