import { useEffect, useRef, useState } from 'preact/hooks';
import { Gauge, Play, Share, Square, Trash, WifiOff } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { recordResult } from '../../app/state';
import { copyText } from '../../app/clipboard';
import { toast } from '../../app/toast';
import { useLive } from '../../app/useLive';
import { db, getSetting, setSetting } from '../../lib/storage';
import type { ExportDoc } from '../../lib/export';
import type { ConfigOptions } from '@cloudflare/speedtest';
import {
  EmptyState,
  ExportButton,
  InputRow,
  ResultRow,
  Section,
  SegmentedControl,
  useCopied,
  CopyIcon,
} from '../../ui';
import {
  CAVEAT,
  PHASE_LABEL,
  PROVIDER,
  dataBytes,
  fmtMbps,
  fmtMs,
  fmtWhen,
  hasResult,
  historyLines,
  maxPlanBytes,
  normaliseSite,
  plans,
  progress,
  runFromSummary,
  runPairs,
  runsToCsv,
  siteStats,
  sitesByRecent,
  type Plan,
  type Run,
  type Summary,
} from './logic';
import './style.css';

type Phase = 'idle' | 'running' | 'done' | 'error';

interface Engine {
  pause(): void;
}

const SITE_KEY = 'speed.site';
const PLAN_KEY = 'speed.plan';

const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

export default function SpeedView() {
  const [siteParam] = useParam('site');
  const [site, setSiteState] = useState(() => siteParam || getSetting(SITE_KEY) || '');
  const [plan, setPlanState] = useState<Plan>(() =>
    getSetting(PLAN_KEY) === 'full' ? 'full' : 'quick',
  );
  const [phase, setPhase] = useState<Phase>('idle');
  const [step, setStep] = useState(-1);
  const [stepType, setStepType] = useState('');
  const [live, setLive] = useState<Summary>({});
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(isOnline);
  const engine = useRef<Engine | null>(null);

  const setSite = (v: string) => {
    setSiteState(v);
    setSetting(SITE_KEY, v.trim() ? v : null);
  };
  const setPlan = (p: Plan) => {
    setPlanState(p);
    setSetting(PLAN_KEY, p);
  };

  const all = useLive(() => db.speedRuns.orderBy('at').reverse().toArray(), [], [] as Run[]);
  const siteName = normaliseSite(site);
  const siteRuns = all.filter((r) => r.site === siteName);
  const sites = sitesByRecent(all);

  const stop = (msg?: string) => {
    engine.current?.pause();
    engine.current = null;
    if (msg) {
      setError(msg);
      setPhase('error');
    } else setPhase('idle');
  };

  useEffect(() => {
    const on = () => setOnline(isOnline());
    const vis = () => {
      if (document.hidden && engine.current)
        stop(
          'Stopped: the app went to the background. iOS pauses web apps there, so keep this screen open until the test finishes.',
        );
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
      document.removeEventListener('visibilitychange', vis);
      engine.current?.pause();
      engine.current = null;
    };
  }, []);

  const start = async () => {
    if (!isOnline()) {
      setOnline(false);
      return;
    }
    setPhase('running');
    setStep(-1);
    setStepType('latency');
    setLive({});
    setRun(null);
    setError('');
    const label = siteName;
    const steps = plans[plan];
    let mod: typeof import('@cloudflare/speedtest');
    try {
      mod = await import('@cloudflare/speedtest');
    } catch {
      setError("The speed test module couldn't load. Reload the app while online and try again.");
      setPhase('error');
      return;
    }
    const SpeedTest = mod.default;
    let lastError = '';
    const e = new SpeedTest({
      autoStart: false,
      // Don't send results to Cloudflare's results log: no analytics.
      logAimApiUrl: null,
      measurements: steps as unknown as ConfigOptions['measurements'],
      abortTestDuration: plan === 'quick' ? 60_000 : 120_000,
    });
    engine.current = e;
    e.onPhaseChange = ({ measurementId, measurement }) => {
      if (engine.current !== e) return;
      setStep(measurementId);
      setStepType(measurement.type);
    };
    e.onResultsChange = () => {
      if (engine.current !== e) return;
      setLive(e.results.getSummary() as Summary);
    };
    e.onError = (msg) => {
      lastError = msg;
    };
    e.onFinish = (results) => {
      if (engine.current !== e) return;
      engine.current = null;
      const r = runFromSummary(results.getSummary() as Summary, label, Date.now(), {
        dataBytes: dataBytes(
          results.getDownloadBandwidthPoints(),
          results.getUploadBandwidthPoints(),
        ),
        plan,
      });
      if (!hasResult(r)) {
        setError(
          `${PROVIDER} couldn't be reached${lastError ? `: ${lastError}` : ''}. Check the connection and try again.`,
        );
        setPhase('error');
        return;
      }
      setRun(r);
      setPhase('done');
      void db.speedRuns.add(r);
      void recordResult({
        toolId: 'speed',
        title: `${fmtMbps(r.downMbps)} down / ${fmtMbps(r.upMbps)} up`,
        summary: `${r.site} · latency ${fmtMs(r.latencyMs)}`,
        href: `#/speed?site=${encodeURIComponent(r.site)}`,
      });
    };
    e.play();
  };

  const runDoc = (): ExportDoc | null =>
    run
      ? {
          title: `Speed test, ${run.site}`,
          date: new Date(run.at),
          results: runPairs(run),
          provider: PROVIDER,
          notes: CAVEAT,
        }
      : null;

  const historyDoc = (): ExportDoc | null => {
    if (!siteRuns.length) return null;
    const s = siteStats(siteRuns);
    return {
      title: `Speed test history, ${siteName}`,
      inputs: [
        ['Site', siteName],
        ['Runs', String(s.runs)],
        ['Median download', fmtMbps(s.downMedian)],
        ['Median upload', fmtMbps(s.upMedian)],
        ['Median latency', fmtMs(s.latencyMedian)],
      ],
      results: historyLines(siteRuns),
      provider: PROVIDER,
    };
  };

  const shareCsv = async () => {
    const csv = runsToCsv(siteRuns);
    const name = `speed-${siteName.replace(/[^\w-]+/g, '-').toLowerCase()}.csv`;
    try {
      const file = new File([csv], name, { type: 'text/csv' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }
    await copyText(csv);
  };

  const deleteRun = async (r: Run) => {
    if (r.id === undefined) return;
    await db.speedRuns.delete(r.id);
    toast('Run deleted');
  };

  const deleteSite = async () => {
    if (!confirm(`Delete all ${siteRuns.length} runs for ${siteName}? This can't be undone.`))
      return;
    await db.speedRuns.bulkDelete(siteRuns.map((r) => r.id!).filter((id) => id !== undefined));
  };

  const running = phase === 'running';
  const shown: Summary | null = running ? live : null;
  const pct = Math.round(progress(step, plans[plan].length, phase === 'done') * 100);

  return (
    <ToolScreen
      id="speed"
      actionBar={
        <>
          {running ? (
            <button type="button" class="btn btn-destructive" onClick={() => stop()}>
              <Square size={18} aria-hidden="true" /> Stop
            </button>
          ) : (
            <button
              type="button"
              class="btn btn-primary"
              onClick={() => void start()}
              disabled={!online}
            >
              <Play size={18} aria-hidden="true" /> {run ? 'Test again' : 'Start test'}
            </button>
          )}
          <ExportButton doc={runDoc} />
        </>
      }
    >
      <Section footer="Results are saved on this device under this site label.">
        <InputRow
          label="Site"
          value={site}
          onInput={setSite}
          placeholder="e.g. Main office, boardroom Wi-Fi"
          paste={false}
          enterKeyHint="done"
        />
      </Section>
      {sites.length > 0 && (
        <div class="chips pad" role="group" aria-label="Saved sites">
          {sites.slice(0, 8).map((s) => (
            <button
              key={s}
              type="button"
              class="chip"
              aria-pressed={s === siteName}
              onClick={() => setSite(s)}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <div class="pad">
        <SegmentedControl
          label="Test size"
          value={plan}
          onChange={setPlan}
          options={[
            { value: 'quick', label: 'Quick' },
            { value: 'full', label: 'Full' },
          ]}
        />
        <p class="t-footnote muted speed-plan-note">
          {plan === 'quick'
            ? `Uses up to about ${Math.round(maxPlanBytes('quick') / 1e6)} MB. Good for cellular and links up to a few hundred Mbps.`
            : `Can use over ${Math.round(maxPlanBytes('full') / 1e9)} GB on fast links. Use it on Wi-Fi for gigabit connections.`}
        </p>
      </div>

      {!online && !running && (
        <div class="card notice speed-card" role="alert">
          <div class="t-headline">
            <WifiOff size={20} aria-hidden="true" class="inline-icon" /> Offline
          </div>
          <div class="t-subhead muted">
            The speed test needs a connection. Your saved history below still works.
          </div>
        </div>
      )}

      {phase === 'idle' && !run && online && (
        <EmptyState
          icon={<Gauge size={40} aria-hidden="true" />}
          title="Speed test"
          text="Download, upload, latency and jitter to Cloudflare's network. Keep this screen open while it runs."
        />
      )}

      {running && (
        <Section header="Testing">
          <div class="pad stack">
            <div class="t-headline" role="status" aria-live="polite">
              {PHASE_LABEL[stepType] ?? 'Starting'}…
            </div>
            <progress class="speed-progress" max={100} value={pct} aria-label="Test progress">
              {pct}%
            </progress>
          </div>
          {shown && <Gauges s={shown} />}
        </Section>
      )}

      {phase === 'error' && (
        <div class="card notice speed-card" role="alert">
          <div class="t-headline">Test didn't finish</div>
          <div class="t-subhead muted">{error}</div>
        </div>
      )}

      {run && phase !== 'running' && (
        <Section
          header={`Result · ${run.site}`}
          footer={<>{CAVEAT} Speed test by Cloudflare (speed.cloudflare.com).</>}
        >
          {runPairs(run).map(([label, value]) => (
            <ResultRow key={label} label={label} value={value} />
          ))}
        </Section>
      )}

      {siteRuns.length > 0 && (
        <Section
          header={`History · ${siteName}`}
          footer={(() => {
            const s = siteStats(siteRuns);
            return `${s.runs} run${s.runs === 1 ? '' : 's'} · median ${fmtMbps(s.downMedian)} down, ${fmtMbps(s.upMedian)} up, ${fmtMs(s.latencyMedian)}`;
          })()}
        >
          {siteRuns.map((r) => (
            <HistoryRow key={r.id} r={r} onDelete={() => void deleteRun(r)} />
          ))}
        </Section>
      )}
      {siteRuns.length > 0 && (
        <div class="pad speed-history-actions">
          <ExportButton doc={historyDoc} label="Copy history" />
          <button type="button" class="btn btn-secondary" onClick={() => void shareCsv()}>
            <Share size={18} aria-hidden="true" /> CSV
          </button>
          <button type="button" class="btn btn-destructive" onClick={() => void deleteSite()}>
            <Trash size={18} aria-hidden="true" /> Delete all
          </button>
        </div>
      )}

      <p class="section-footer speed-credit">
        Measurements by Cloudflare's open-source speed test (@cloudflare/speedtest, MIT) against
        speed.cloudflare.com. Results aren't sent to Cloudflare's results log.
      </p>
    </ToolScreen>
  );
}

function Gauges({ s }: { s: Summary }) {
  const v = (bps?: number) => fmtMbps(bps === undefined ? undefined : bps / 1e6);
  return (
    <div class="speed-gauges">
      <div>
        <span class="t-footnote muted">Download</span>
        <span class="mono speed-big">{v(s.download)}</span>
      </div>
      <div>
        <span class="t-footnote muted">Upload</span>
        <span class="mono speed-big">{v(s.upload)}</span>
      </div>
      <div>
        <span class="t-footnote muted">Latency</span>
        <span class="mono">{fmtMs(s.latency)}</span>
      </div>
      <div>
        <span class="t-footnote muted">Jitter</span>
        <span class="mono">{fmtMs(s.jitter ?? undefined)}</span>
      </div>
    </div>
  );
}

function HistoryRow({ r, onDelete }: { r: Run; onDelete: () => void }) {
  const [copied, copy] = useCopied();
  const line = `${fmtWhen(r.at)}: down ${fmtMbps(r.downMbps)}, up ${fmtMbps(r.upMbps)}, latency ${fmtMs(r.latencyMs)}, jitter ${fmtMs(r.jitterMs)}`;
  return (
    <div class={`row speed-run${copied ? ' copied' : ''}`}>
      <button
        type="button"
        class="speed-run-main"
        onClick={() => void copy(line)}
        aria-label={`${line}. Tap to copy.`}
      >
        <span class="t-footnote muted">{fmtWhen(r.at)}</span>
        <span class="mono">
          ↓ {fmtMbps(r.downMbps)} · ↑ {fmtMbps(r.upMbps)} · {fmtMs(r.latencyMs)}
        </span>
        <CopyIcon />
      </button>
      <button
        type="button"
        class="icon-btn"
        aria-label={`Delete run from ${fmtWhen(r.at)}`}
        onClick={onDelete}
      >
        <Trash size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
