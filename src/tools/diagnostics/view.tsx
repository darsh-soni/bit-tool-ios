import { useEffect, useState } from 'preact/hooks';
import { Copy, Play, Share } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { Section, StatusPill, Row } from '../../ui';
import { copyText } from '../../app/clipboard';
import { shareText } from '../../lib/export';
import { isStandalone, parseIOS } from '../../app/platform';
import { swState, VERSION } from '../../app/pwa';
import { recordResult } from '../../app/state';
import { formatBytes } from '../../lib/packs';
import { APP_NAME } from '../../app/brand';
import {
  ENDPOINTS,
  formatReport,
  probe,
  summarise,
  type DeviceFacts,
  type ProbeResult,
} from './logic';

const VERDICT = {
  ok: { status: 'ok', label: 'OK' },
  warn: { status: 'warn', label: 'Warn' },
  fail: { status: 'fail', label: 'Fail' },
  offline: { status: 'info', label: 'Offline' },
} as const;

function safeAreas(): string {
  const probeEl = document.createElement('div');
  const sides = ['top', 'right', 'bottom', 'left'] as const;
  for (const s of sides) probeEl.style.setProperty(`padding-${s}`, `env(safe-area-inset-${s})`);
  probeEl.style.position = 'fixed';
  probeEl.style.visibility = 'hidden';
  document.body.appendChild(probeEl);
  const cs = getComputedStyle(probeEl);
  const out = sides
    .map((s) => `${s} ${parseFloat(cs.getPropertyValue(`padding-${s}`)) || 0}`)
    .join(', ');
  probeEl.remove();
  return out;
}

async function collectDevice(): Promise<DeviceFacts> {
  const ua = navigator.userAgent;
  const ios = parseIOS(ua);
  const facts: DeviceFacts = {};
  facts['Running standalone'] = isStandalone()
    ? 'yes (Home Screen web app)'
    : 'no (in the browser)';
  facts['iOS version'] = ios.isIOS
    ? `${ios.estimate ?? '?'} (UA OS token ${ios.uaOS ?? '?'}${ios.safari ? `, Safari ${ios.safari}` : ''}; Apple freezes the OS token since iOS 26)`
    : 'not iOS';
  facts['User agent'] = ua;
  facts['Online'] = navigator.onLine ? 'yes' : 'no';

  if ('wakeLock' in navigator) {
    try {
      const lock = await navigator.wakeLock.request('screen');
      await lock.release();
      facts['Screen Wake Lock'] = 'available (request succeeded)';
    } catch (e) {
      facts['Screen Wake Lock'] =
        `API present, request failed: ${e instanceof Error ? e.message : String(e)}`;
    }
  } else facts['Screen Wake Lock'] = 'not available';

  if (typeof navigator.mediaDevices?.getUserMedia === 'function') {
    let cams = '?';
    try {
      cams = String(
        (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
          .length,
      );
    } catch {
      /* ignore */
    }
    facts['Camera'] =
      `getUserMedia available; ${cams} video input(s) listed (labels hidden until permission)`;
  } else facts['Camera'] = 'getUserMedia not available';
  facts['BarcodeDetector (native)'] =
    'BarcodeDetector' in window ? 'yes' : 'no (app uses the bundled zxing-wasm engine)';

  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      facts['Storage estimate'] =
        `${formatBytes(est.usage ?? 0)} used of ${formatBytes(est.quota ?? 0)}`;
    } catch {
      facts['Storage estimate'] = 'failed';
    }
  } else facts['Storage estimate'] = 'not available';
  facts['Storage persisted'] = navigator.storage?.persisted
    ? (await navigator.storage.persisted().catch(() => null)) === true
      ? 'yes'
      : 'no'
    : 'not available';

  facts['Service worker'] = 'serviceWorker' in navigator ? swState.value : 'unsupported';
  facts['Clipboard read'] =
    typeof navigator.clipboard?.readText === 'function' ? 'available' : 'not available';
  facts['Share sheet'] = 'share' in navigator ? 'available' : 'not available';
  facts['View Transitions'] = 'startViewTransition' in document ? 'yes' : 'no';
  facts['Screen'] =
    `${screen.width}×${screen.height} pt @${devicePixelRatio}x, viewport ${innerWidth}×${innerHeight}`;
  facts['Safe areas (px)'] = safeAreas();
  facts['Colour scheme'] = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  facts['Root font size'] =
    `${getComputedStyle(document.documentElement).fontSize} (Dynamic Type; 17px is default)`;
  facts['Reduced motion'] = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'on' : 'off';
  return facts;
}

export default function Diagnostics() {
  const [results, setResults] = useState<Record<string, ProbeResult>>({});
  const [device, setDevice] = useState<DeviceFacts>({});
  const [running, setRunning] = useState(false);
  const [ranAt, setRanAt] = useState<Date | null>(null);

  const run = async () => {
    setRunning(true);
    setResults({});
    const at = new Date();
    const [facts, ...probes] = await Promise.all([
      collectDevice(),
      ...ENDPOINTS.map((ep) =>
        probe(ep).then((r) => {
          setResults((prev) => ({ ...prev, [ep.id]: r }));
          return r;
        }),
      ),
    ]);
    setDevice(facts);
    setRanAt(at);
    setRunning(false);
    void recordResult({
      toolId: 'diagnostics',
      title: 'Diagnostics',
      summary: summarise(probes),
      href: '#/diagnostics',
    });
  };

  useEffect(() => {
    void run();
  }, []);

  const report = () =>
    formatReport(Object.values(results), device, {
      app: APP_NAME,
      version: VERSION.label,
      at: ranAt ?? new Date(),
    });

  return (
    <ToolScreen
      id="diagnostics"
      actions={
        <button
          type="button"
          class="icon-btn"
          aria-label="Share report"
          disabled={running}
          onClick={async () => {
            if (!(await shareText(`${APP_NAME} diagnostics`, report()))) await copyText(report());
          }}
        >
          <Share size={22} aria-hidden="true" />
        </button>
      }
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-secondary"
            disabled={running}
            onClick={() => void run()}
          >
            <Play size={18} aria-hidden="true" />
            {running ? 'Running…' : 'Run again'}
          </button>
          <button
            type="button"
            class="btn btn-primary"
            disabled={running}
            onClick={() => void copyText(report())}
          >
            <Copy size={18} aria-hidden="true" />
            Copy report
          </button>
        </>
      }
    >
      <p class="t-subhead muted" style={{ margin: '0 0 0 4px' }}>
        Calls each live service directly from this phone and reports what works.
      </p>
      <Section header="Live services" id="diag-services">
        {ENDPOINTS.map((ep) => {
          const r = results[ep.id];
          const v = r ? VERDICT[r.verdict] : null;
          return (
            <div
              class="row"
              key={ep.id}
              style={{ alignItems: 'flex-start', flexDirection: 'column', gap: '6px' }}
            >
              <div style={{ display: 'flex', width: '100%', gap: '8px', alignItems: 'center' }}>
                <span class="row-main">
                  <span class="t-headline" style={{ display: 'block' }}>
                    {ep.name}
                  </span>
                  <span class="t-footnote muted">
                    {ep.provider} · {ep.usedBy}
                  </span>
                </span>
                {v ? (
                  <StatusPill status={v.status} label={v.label} />
                ) : (
                  <span class="t-footnote muted">testing…</span>
                )}
              </div>
              {r && (
                <dl class="kv" style={{ margin: 0 }}>
                  <dt>Reachable</dt>
                  <dd>{r.reachable === null ? 'unknown' : r.reachable ? 'yes' : 'no'}</dd>
                  <dt>CORS-readable</dt>
                  <dd>{r.cors === null ? 'unknown' : r.cors ? 'yes' : 'no'}</dd>
                  <dt>HTTP status</dt>
                  <dd class="mono">{r.status ?? '—'}</dd>
                  <dt>Latency</dt>
                  <dd class="mono">{r.ms !== undefined ? `${r.ms} ms` : '—'}</dd>
                  {r.finalUrl && (
                    <>
                      <dt>Redirected to</dt>
                      <dd class="mono">{r.finalUrl}</dd>
                    </>
                  )}
                </dl>
              )}
              {r?.note && <span class="t-footnote muted">{r.note}</span>}
              {r?.sample && (
                <div class="sample mono" style={{ width: '100%' }}>
                  {r.sample}
                </div>
              )}
            </div>
          );
        })}
      </Section>
      <Section header="This device" id="diag-device">
        {Object.keys(device).length === 0 ? (
          <Row label="Collecting…" />
        ) : (
          Object.entries(device).map(([k, v]) => (
            <Row key={k} label={k} detail={<span class="mono">{v}</span>} />
          ))
        )}
      </Section>
    </ToolScreen>
  );
}
