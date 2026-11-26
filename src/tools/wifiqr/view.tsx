import { useEffect, useRef, useState } from 'preact/hooks';
import {
  Camera as CameraIcon,
  CameraOff,
  Eye,
  EyeOff,
  Monitor,
  Printer,
  QrCode,
  Wifi,
} from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { navigate } from '../../app/router';
import { recordResult } from '../../app/state';
import { showHandoff } from '../../app/handoff';
import { toast } from '../../app/toast';
import type { ExportDoc } from '../../lib/export';
import {
  EmptyState,
  ExportButton,
  InputRow,
  ResultRow,
  Row,
  Section,
  SegmentedControl,
  SwitchRow,
} from '../../ui';
import { Camera } from '../scan/Camera';
import {
  SECURITY_OPTIONS,
  buildWifi,
  parseWifi,
  securityLabel,
  toSecurity,
  validate,
  type Security,
} from './logic';
import { qrObjectUrl } from './qr';
import { takeWifiHandoff } from './handoff';
import './style.css';

type View = 'read' | 'make';

const SAMPLE = 'WIFI:T:WPA;S:Example Guest;P:correct-horse-42;;';

export default function WifiQrView() {
  const [ssid, setSsid] = useParam('s');
  const [t] = useParam('t');
  const [v, setV] = useParam('v');
  // Scanner handoff (may carry a password): read once, keep only in memory.
  const [handoff] = useState(() => takeWifiHandoff());
  const view: View = v === 'read' || v === 'make' ? v : ssid || t ? 'make' : 'read';
  const [raw, setRaw] = useState(handoff ?? '');
  const [password, setPassword] = useState('');

  const useForSign = (c: NonNullable<ReturnType<typeof parseWifi>>) => {
    setPassword(c.password);
    updateParams({
      v: 'make',
      s: c.ssid,
      t: toSecurity(c.security),
      h: c.hidden ? '1' : undefined,
    });
  };

  return view === 'read' ? (
    <ReadView raw={raw} setRaw={setRaw} setView={(x) => setV(x)} onUse={useForSign} />
  ) : (
    <MakeView
      ssid={ssid}
      setSsid={setSsid}
      password={password}
      setPassword={setPassword}
      setView={(x) => setV(x)}
    />
  );
}

function ModeSwitch({ view, setView }: { view: View; setView: (v: View) => void }) {
  return (
    <div class="pad">
      <SegmentedControl<View>
        label="Wi-Fi QR mode"
        options={[
          { value: 'read', label: 'Read' },
          { value: 'make', label: 'Generate' },
        ]}
        value={view}
        onChange={setView}
      />
    </div>
  );
}

// ---------- Read ----------

function ReadView({
  raw,
  setRaw,
  setView,
  onUse,
}: {
  raw: string;
  setRaw: (s: string) => void;
  setView: (v: View) => void;
  onUse: (c: NonNullable<ReturnType<typeof parseWifi>>) => void;
}) {
  const [scanning, setScanning] = useState(false);
  const parsed = parseWifi(raw);

  useEffect(() => {
    if (!parsed) return;
    void recordResult({
      toolId: 'wifiqr',
      title: `Wi-Fi: ${parsed.ssid}`,
      summary: securityLabel(parsed.security),
      href: `#/wifiqr?v=read`,
    });
  }, [parsed?.ssid]);

  const doc = (): ExportDoc | null =>
    parsed
      ? {
          title: `Wi-Fi network ${parsed.ssid}`,
          results: [
            ['Network (SSID)', parsed.ssid],
            ['Security', securityLabel(parsed.security)],
            ['Hidden', parsed.hidden ? 'yes' : 'no'],
          ],
          notes: 'Password not included.',
        }
      : null;

  return (
    <ToolScreen
      id="wifiqr"
      actionBar={
        <>
          <ExportButton doc={doc} />
          <button type="button" class="btn btn-primary" onClick={() => setScanning((s) => !s)}>
            {scanning ? (
              <CameraOff size={18} aria-hidden="true" />
            ) : (
              <CameraIcon size={18} aria-hidden="true" />
            )}
            {scanning ? 'Stop' : 'Scan QR'}
          </button>
        </>
      }
    >
      <ModeSwitch view="read" setView={setView} />
      <Camera
        active={scanning}
        formats={['qr_code']}
        hint="Point at a Wi-Fi QR code"
        onRead={(text) => {
          setRaw(text);
          if (!parseWifi(text)) toast("That QR code isn't a Wi-Fi network", 3000);
        }}
        onStop={() => setScanning(false)}
      />
      <Section footer="The text stays in memory only; it isn't saved or put in the link.">
        <InputRow
          label="Or paste the QR text"
          value={raw}
          onInput={setRaw}
          placeholder="WIFI:T:WPA;S:…;P:…;;"
          enterKeyHint="done"
        />
      </Section>

      {!raw.trim() && !scanning && (
        <EmptyState
          icon={<Wifi size={40} aria-hidden="true" />}
          title="Read a Wi-Fi QR code"
          text="Scan a code on a router, sign or another phone's share screen to see the network name, security and password."
          sample="a sample code"
          onSample={() => setRaw(SAMPLE)}
        />
      )}
      {raw.trim() && !parsed && (
        <p class="section-footer" role="alert">
          {/^WIFI:/i.test(raw.trim())
            ? 'This WIFI: text has no network name (S:).'
            : "That isn't a Wi-Fi QR payload (it should start with WIFI:)."}
        </p>
      )}

      {parsed && (
        <>
          <Section header="Network">
            <ResultRow label="Network (SSID)" value={parsed.ssid} />
            <ResultRow label="Security" value={securityLabel(parsed.security)} mono={false} />
            {parsed.password ? (
              <ResultRow label="Password" value={parsed.password} sensitive />
            ) : (
              <Row label="Password" detail="None" />
            )}
            <ResultRow label="Hidden network" value={parsed.hidden ? 'Yes' : 'No'} mono={false} />
          </Section>
          <Section>
            {parsed.password && (
              <Row
                icon={<Monitor size={20} aria-hidden="true" />}
                label="Show password on screen"
                detail="Big text for someone to type"
                onClick={() => {
                  showHandoff.value = { text: parsed.password, sensitive: true };
                  navigate('/show');
                }}
              />
            )}
            <Row
              icon={<QrCode size={20} aria-hidden="true" />}
              label="Make a printable sign from this"
              onClick={() => onUse(parsed)}
            />
          </Section>
        </>
      )}
    </ToolScreen>
  );
}

// ---------- Generate ----------

function MakeView({
  ssid,
  setSsid,
  password,
  setPassword,
  setView,
}: {
  ssid: string;
  setSsid: (s: string) => void;
  password: string;
  setPassword: (s: string) => void;
  setView: (v: View) => void;
}) {
  const [t, setT] = useParam('t', 'WPA');
  const [h, setH] = useParam('h');
  const security: Security = toSecurity(t);
  const hidden = h === '1';
  const [reveal, setReveal] = useState(false);
  const [printPassword, setPrintPassword] = useState(true);
  const [img, setImg] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const last = useRef<string | null>(null);

  const config = { ssid, security, password: security === 'nopass' ? '' : password, hidden };
  const problem = validate(config);
  const payload = ssid ? buildWifi(config) : '';

  useEffect(() => {
    if (!payload) {
      setImg(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      qrObjectUrl(payload)
        .then((url) => {
          if (cancelled) return URL.revokeObjectURL(url);
          if (last.current) URL.revokeObjectURL(last.current);
          last.current = url;
          setImg(url);
          setErr('');
        })
        .catch((e: unknown) =>
          setErr(
            `Couldn't draw the QR code (${e instanceof Error ? e.message : String(e)}). Open this tool once while online so the QR engine is cached.`,
          ),
        );
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [payload]);

  useEffect(
    () => () => {
      if (last.current) URL.revokeObjectURL(last.current);
    },
    [],
  );

  useEffect(() => {
    if (!ssid || problem) return;
    const id = setTimeout(() => {
      void recordResult({
        toolId: 'wifiqr',
        title: `Wi-Fi QR: ${ssid}`,
        summary: SECURITY_OPTIONS.find((o) => o.value === security)!.label,
        href: `#/wifiqr?v=make&s=${encodeURIComponent(ssid)}&t=${security}`,
      });
    }, 1500);
    return () => clearTimeout(id);
  }, [ssid, security, !!problem]);

  const doc = (): ExportDoc | null =>
    ssid
      ? {
          title: `Wi-Fi QR ${ssid}`,
          results: [
            ['Network (SSID)', ssid],
            ['Security', securityLabel(security)],
            ['Hidden', hidden ? 'yes' : 'no'],
          ],
          notes: 'Password not included.',
        }
      : null;

  const print = () => {
    if (!img) {
      toast(problem ?? 'Enter a network name first');
      return;
    }
    window.print();
  };

  return (
    <ToolScreen
      id="wifiqr"
      actionBar={
        <>
          <ExportButton doc={doc} />
          <button type="button" class="btn btn-primary" onClick={print}>
            <Printer size={18} aria-hidden="true" />
            Print sign
          </button>
        </>
      }
    >
      <ModeSwitch view="make" setView={setView} />
      <Section>
        <InputRow
          label="Network name (SSID)"
          value={ssid}
          onInput={setSsid}
          placeholder="Example Guest"
          enterKeyHint="next"
        />
        <div class="pad">
          <SegmentedControl<Security>
            label="Security"
            options={SECURITY_OPTIONS}
            value={security}
            onChange={(x) => setT(x)}
          />
        </div>
        {security !== 'nopass' && (
          <div class="input-row">
            <label class="input-label" for="wifiqr-pw">
              Password
            </label>
            <div class="input-wrap">
              <input
                id="wifiqr-pw"
                class="input mono"
                type={(reveal ? 'text' : 'password') as 'password'}
                value={password}
                autocapitalize="off"
                autocorrect="off"
                spellcheck={false}
                autocomplete="off"
                onInput={(e) => setPassword((e.currentTarget as HTMLInputElement).value)}
              />
              <button
                type="button"
                class="btn btn-secondary btn-small"
                aria-pressed={reveal}
                aria-label={reveal ? 'Hide password' : 'Show password'}
                onClick={() => setReveal((r) => !r)}
              >
                {reveal ? (
                  <EyeOff size={20} aria-hidden="true" />
                ) : (
                  <Eye size={20} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        )}
        <SwitchRow
          label="Hidden network"
          detail="The SSID isn't broadcast"
          checked={hidden}
          onChange={(x) => setH(x ? '1' : '')}
        />
        {security !== 'nopass' && (
          <SwitchRow
            label="Print the password as text"
            detail="For devices that can't scan"
            checked={printPassword}
            onChange={setPrintPassword}
          />
        )}
      </Section>
      <p class="section-footer">
        The password stays in memory only: it isn't saved, put in the link or kept in history.
      </p>

      {problem && ssid && (
        <p class="section-footer wifiqr-warn" role="status">
          {problem}
        </p>
      )}
      {err && (
        <p class="section-footer wifiqr-warn" role="alert">
          {err}
        </p>
      )}

      {!ssid ? (
        <EmptyState
          icon={<QrCode size={40} aria-hidden="true" />}
          title="Make a Wi-Fi sign"
          text="Guests scan the code with the Camera app to join. Print it or show it on screen."
          sample="Example Guest"
          onSample={() => setSsid('Example Guest')}
        />
      ) : (
        <>
          <section class="section wifiqr-sign" aria-label="Printable sign preview">
            <div class="wifiqr-sign-inner">
              <p class="wifiqr-sign-title">Wi-Fi</p>
              <p class="wifiqr-sign-ssid">{ssid}</p>
              {img && <img class="wifiqr-qr" src={img} alt={`QR code to join ${ssid}`} />}
              {security !== 'nopass' && printPassword && password && (
                <p class="wifiqr-sign-pw">
                  <span>Password</span>
                  <span class="mono">{password}</span>
                </p>
              )}
              <p class="wifiqr-sign-hint">Point your phone's camera at the code to join.</p>
            </div>
          </section>
          <p class="section-footer wifiqr-noprint">
            If Print does nothing in the Home Screen app, open the page in Safari and use Share ›
            Print, or take a screenshot.
          </p>
          <Section header="Payload">
            <ResultRow label="QR text" value={payload} sensitive={security !== 'nopass'} />
          </Section>
        </>
      )}
    </ToolScreen>
  );
}
