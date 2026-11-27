import { useRef, useState } from 'preact/hooks';
import {
  ArrowRight,
  Camera as CameraIcon,
  CameraOff,
  ExternalLink,
  ImageUp,
  ScanLine,
  Trash,
  Wifi,
} from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { recordResult } from '../../app/state';
import { navigate } from '../../app/router';
import { TOOLS } from '../../app/registry';
import { suggest } from '../../app/suggest';
import { toast } from '../../app/toast';
import { detect } from '../../lib/detect';
import { db, type ScanRecord } from '../../lib/storage';
import type { ExportDoc } from '../../lib/export';
import { EmptyState, ExportButton, ResultRow, Row, Section, SegmentedControl } from '../../ui';
import { Camera, type StopReason } from './Camera';
import { cameraError, decodeImage, formatLabel } from './engine';
import { SCAN_HISTORY_LIMIT, formatWhen, httpUrl, isWifiPayload, redactForHistory } from './logic';
import { useLive } from '../../app/useLive';
import { setWifiHandoff } from '../wifiqr/handoff';

type Mode = 'single' | 'continuous';

interface Read {
  text: string;
  format: string;
  at: number;
}

async function saveScan(r: Read) {
  await db.transaction('rw', db.scans, async () => {
    await db.scans.add({ text: redactForHistory(r.text), format: r.format, at: r.at });
    const keys = await db.scans.orderBy('at').reverse().primaryKeys();
    if (keys.length > SCAN_HISTORY_LIMIT) await db.scans.bulkDelete(keys.slice(SCAN_HISTORY_LIMIT));
  });
}

function OpenIn({ text }: { text: string }) {
  const url = httpUrl(text);
  const wifi = isWifiPayload(text);
  const targets = suggest(detect(text), TOOLS).flatMap((s) =>
    s.tools
      .filter((t) => t.tool.available && t.tool.id !== 'scan')
      .map((t) => ({ ...t, kind: s.label })),
  );
  if (!url && !wifi && targets.length === 0) return null;
  return (
    <Section header="Open in">
      {wifi && (
        <Row
          icon={<Wifi size={20} aria-hidden="true" />}
          label="Wi-Fi QR"
          detail="Show the network name, security and password"
          trailing={<ArrowRight size={18} aria-hidden="true" />}
          onClick={() => {
            setWifiHandoff(text);
            navigate('/wifiqr');
          }}
        />
      )}
      {targets.map((t) => {
        const Icon = t.tool.icon;
        return (
          <Row
            key={t.tool.id}
            icon={<Icon size={20} aria-hidden="true" />}
            label={t.tool.name}
            detail={t.kind}
            href={t.href}
            trailing={<ArrowRight size={18} aria-hidden="true" />}
          />
        );
      })}
      {url && (
        <Row
          icon={<ExternalLink size={20} aria-hidden="true" />}
          label="Open link in Safari"
          detail={new URL(url).host}
          href={url}
        />
      )}
    </Section>
  );
}

export default function ScanView() {
  const [modeParam, setMode] = useParam('mode', 'single');
  const mode: Mode = modeParam === 'continuous' ? 'continuous' : 'single';
  const [active, setActive] = useState(false);
  const [latest, setLatest] = useState<Read | null>(null);
  const [session, setSession] = useState<Read[]>([]);
  const [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const history = useLive(
    () => db.scans.orderBy('at').reverse().limit(SCAN_HISTORY_LIMIT).toArray(),
    [],
    [] as ScanRecord[],
  );

  const addRead = (text: string, format: string) => {
    const r = { text, format, at: Date.now() };
    setLatest(r);
    setSession((prev) => [r, ...prev].slice(0, SCAN_HISTORY_LIMIT));
    void saveScan(r);
    void recordResult({
      toolId: 'scan',
      title: `${formatLabel(format)}: ${isWifiPayload(text) ? 'Wi-Fi network' : text.slice(0, 40)}`,
      summary: 'Scanner',
      href: '#/scan',
    });
  };

  const onStop = (reason: StopReason) => {
    setActive(false);
    if (reason === 'hidden') setMessage('Camera paused while the app was in the background.');
  };

  const scanPhoto = async (f: File) => {
    setMessage('');
    try {
      const codes = await decodeImage(f);
      if (codes.length === 0)
        setMessage(
          'No barcode found in that photo. Try closer, sharper, with the code filling more of the frame.',
        );
      for (const c of codes) addRead(c.text, c.format);
    } catch (e) {
      setMessage(`Couldn't read that photo. ${cameraError(e)}`);
    }
  };

  const clearHistory = async () => {
    if (!confirm(`Delete all ${history.length} saved scans? This can't be undone.`)) return;
    await db.scans.clear();
    setSession([]);
    toast('Scan history cleared');
  };

  const doc = (): ExportDoc | null => {
    const reads = session.length ? session : latest ? [latest] : [];
    if (!reads.length) return null;
    return {
      title: reads.length === 1 ? 'Scanned code' : `Scanned codes (${reads.length})`,
      results: reads.map(
        (r) => [formatLabel(r.format), redactForHistory(r.text)] as [string, string],
      ),
    };
  };

  return (
    <ToolScreen
      id="scan"
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" onClick={() => file.current?.click()}>
            <ImageUp size={18} aria-hidden="true" />
            Scan photo
          </button>
          {active ? (
            <button type="button" class="btn btn-primary" onClick={() => setActive(false)}>
              <CameraOff size={18} aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              class="btn btn-primary"
              onClick={() => {
                setMessage('');
                setActive(true);
              }}
            >
              <CameraIcon size={18} aria-hidden="true" />
              Scan
            </button>
          )}
        </>
      }
    >
      <div class="pad">
        <SegmentedControl<Mode>
          label="Scan mode"
          options={[
            { value: 'single', label: 'Single' },
            { value: 'continuous', label: 'Continuous' },
          ]}
          value={mode}
          onChange={(v) => setMode(v)}
        />
      </div>

      <Camera
        active={active}
        continuous={mode === 'continuous'}
        onRead={addRead}
        onStop={onStop}
        hint={
          mode === 'continuous'
            ? 'Continuous: each new code is added below'
            : 'Point at a barcode, QR or Data Matrix'
        }
      />

      {!active && !latest && (
        <EmptyState
          icon={<ScanLine size={44} aria-hidden="true" />}
          title="Scanner"
          text={
            mode === 'continuous'
              ? 'Continuous mode keeps scanning and adds each new code. The same code is ignored for a few seconds.'
              : 'Single mode stops after the first code. Reads QR, Code 128, Code 39, EAN-13 and Data Matrix. For tiny labels, Scan photo often works better: the Camera app focuses closer.'
          }
        />
      )}

      {message && (
        <p class="section-footer" role="status">
          {message}
        </p>
      )}

      <input
        ref={file}
        type="file"
        accept="image/*"
        capture="environment"
        class="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = (e.currentTarget as HTMLInputElement).files?.[0];
          if (f) void scanPhoto(f);
          (e.currentTarget as HTMLInputElement).value = '';
        }}
      />

      {latest && (
        <>
          <Section
            header="Result"
            footer={
              isWifiPayload(latest.text)
                ? "Wi-Fi passwords aren't kept in scan history."
                : undefined
            }
          >
            <ResultRow label={formatLabel(latest.format)} value={latest.text} />
          </Section>
          <OpenIn text={latest.text} />
          <div class="pad">
            <ExportButton doc={doc} label={session.length > 1 ? 'Copy scans' : 'Copy scan'} />
          </div>
        </>
      )}

      {history.length > 0 && (
        <Section
          header={
            <span
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <span>History ({history.length})</span>
              <button
                type="button"
                class="btn btn-plain btn-small"
                onClick={() => void clearHistory()}
                aria-label="Clear scan history"
              >
                <Trash size={18} aria-hidden="true" />
                Clear
              </button>
            </span>
          }
          footer={`Last ${SCAN_HISTORY_LIMIT} scans, kept on this device only.`}
        >
          {history.map((r) => (
            <ResultRow
              key={r.id}
              label={`${formatLabel(r.format)} · ${formatWhen(r.at)}`}
              value={r.text}
            />
          ))}
        </Section>
      )}
    </ToolScreen>
  );
}
