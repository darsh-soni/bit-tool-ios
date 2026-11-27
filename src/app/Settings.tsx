import { useEffect, useRef, useState } from 'preact/hooks';
import {
  Download,
  ExternalLink,
  RefreshCw,
  Stethoscope,
  Upload,
  Package,
  HardDrive,
  Lock,
} from 'lucide-preact';
import { Screen, Section, Row, SegmentedControl, BottomSheet } from '../ui';
import {
  encryptBackup,
  decryptBackup,
  isEncryptedBackup,
  type EncryptedBackup,
} from '../lib/backupCrypto';
import { appearance, type Appearance } from './theme';
import { getSetting, setSetting, exportBackup, importBackup, eraseAll } from '../lib/storage';
import { checkForUpdate, swState, VERSION } from './pwa';
import { toast } from './toast';
import { APP_NAME, APP_DESCRIPTION, BIT_TOOLS_PORTAL_URL } from './brand';
import { PACKS, packSize, downloadPack, clearPack, formatBytes, type Pack } from '../lib/packs';
import { loadUserData } from './state';
import type { ResolverId } from '../lib/doh';

export default function Settings() {
  const [resolver, setResolver] = useState<ResolverId>(
    getSetting('resolver') === 'google' ? 'google' : 'cloudflare',
  );
  return (
    <Screen title="Settings" back="/" backLabel="Home">
      <Section header="Appearance" footer="System follows your iPhone's Light/Dark setting.">
        <div class="row">
          <SegmentedControl<Appearance>
            label="Appearance"
            value={appearance.value}
            onChange={(v) => (appearance.value = v)}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </div>
      </Section>

      <Section header="DNS resolver" footer="Used by DNS and mail lookups (DNS-over-HTTPS).">
        <div class="row">
          <SegmentedControl<ResolverId>
            label="DNS resolver"
            value={resolver}
            onChange={(v) => {
              setResolver(v);
              setSetting('resolver', v);
            }}
            options={[
              { value: 'cloudflare', label: 'Cloudflare' },
              { value: 'google', label: 'Google' },
            ]}
          />
        </div>
      </Section>

      <Section header="Offline packs" footer="Packs download on first use and then work offline.">
        {PACKS.map((p) => (
          <PackRow key={p.id} pack={p} />
        ))}
      </Section>

      <StorageSection />
      <BackupSection />

      <Section header="Updates">
        <Row label="Version" trailing={<span class="mono">{VERSION.label}</span>} />
        <Row label="Service worker" detail={swState.value} />
        <Row
          icon={<RefreshCw size={20} aria-hidden="true" />}
          label="Check for updates"
          onClick={async () => toast(await checkForUpdate(), 3500)}
        />
        <Row
          icon={<Stethoscope size={20} aria-hidden="true" />}
          label="Diagnostics"
          detail="Test every live service from this phone"
          href="#/diagnostics"
        />
      </Section>

      <Section
        header="Erase"
        footer="Removes favourites, recent results, serial batches, timers, links, templates, contacts, settings and offline packs from this iPhone. Export a backup first if you need it."
      >
        <button
          type="button"
          class="row"
          style={{ color: 'var(--fail)' }}
          onClick={async () => {
            if (!window.confirm('Erase all BIT Pocket data on this device? This cannot be undone.'))
              return;
            await eraseAll();
            location.reload();
          }}
        >
          <span class="row-main">Erase all data on this device…</span>
        </button>
      </Section>

      <Section
        header="About"
        footer="No analytics, no ads, no accounts. Everything you enter stays on this device unless you copy, share or export it."
      >
        <Row label={APP_NAME} detail={APP_DESCRIPTION} />
        <a class="row" href={BIT_TOOLS_PORTAL_URL} target="_blank" rel="noopener noreferrer">
          <span class="row-main">BIT Tools Portal</span>
          <ExternalLink size={18} aria-hidden="true" class="muted" />
        </a>
        <Row
          label="Open-source credits"
          detail="Preact, @preact/signals, Dexie, MiniSearch, barcode-detector and zxing-wasm (ZXing C++), Lucide icons, Workbox."
        />
      </Section>
    </Screen>
  );
}

function PackRow({ pack }: { pack: Pack }) {
  const [size, setSize] = useState<number | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const refresh = () => void packSize(pack).then(setSize, () => setSize(null));
  useEffect(refresh, [pack]);
  if (!pack.url) {
    return (
      <Row
        icon={<Package size={20} aria-hidden="true" />}
        label={pack.name}
        detail={`${pack.detail} · arrives in Phase ${pack.phase}`}
      />
    );
  }
  return (
    <div class="row">
      <Package size={20} aria-hidden="true" />
      <span class="row-main">
        <span>{pack.name}</span>
        <span class="t-footnote muted">
          {pack.detail} ·{' '}
          {size === undefined
            ? 'checking…'
            : size === null
              ? 'not downloaded'
              : `saved, ${formatBytes(size)}`}
        </span>
      </span>
      {size ? (
        <button
          type="button"
          class="btn btn-destructive btn-small"
          disabled={busy}
          onClick={async () => {
            await clearPack(pack);
            refresh();
            toast(`${pack.name} cleared`);
          }}
        >
          Clear
        </button>
      ) : (
        <button
          type="button"
          class="btn btn-secondary btn-small"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await downloadPack(pack);
              toast(`${pack.name} saved for offline use`);
            } catch (e) {
              toast(e instanceof Error ? e.message : String(e), 4000);
            }
            setBusy(false);
            refresh();
          }}
        >
          {busy ? 'Saving…' : 'Download'}
        </button>
      )}
    </div>
  );
}

function StorageSection() {
  const [est, setEst] = useState<{ usage?: number; quota?: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const supported = typeof navigator !== 'undefined' && !!navigator.storage;
  const refresh = () => {
    if (!supported) return;
    void navigator.storage.estimate?.().then(setEst, () => setEst(null));
    void navigator.storage.persisted?.().then(setPersisted, () => setPersisted(null));
  };
  useEffect(refresh, []);
  return (
    <Section
      header="Storage"
      footer="Persistent storage asks iOS not to evict this app's data when space runs low. Home Screen web apps are usually granted it."
    >
      <Row
        icon={<HardDrive size={20} aria-hidden="true" />}
        label="Used on this device"
        trailing={
          <span class="mono">
            {est?.usage !== undefined
              ? `${formatBytes(est.usage)}${est.quota ? ` of ${formatBytes(est.quota)}` : ''}`
              : supported
                ? '…'
                : 'unknown'}
          </span>
        }
      />
      <Row
        label="Persistent storage"
        trailing={
          <span>
            {persisted === null
              ? supported
                ? 'unknown'
                : 'not supported'
              : persisted
                ? 'On'
                : 'Off'}
          </span>
        }
      />
      {supported && navigator.storage.persist && !persisted && (
        <Row
          label="Request persistent storage"
          onClick={async () => {
            const ok = await navigator.storage.persist().catch(() => false);
            setPersisted(ok);
            toast(
              ok
                ? 'Storage is now persistent'
                : 'iOS declined. Install to the Home Screen and try again.',
              4000,
            );
          }}
        />
      )}
    </Section>
  );
}

function saveFile(json: string, name: string) {
  const f = new File([json], name, { type: 'application/json' });
  return f;
}

async function shareOrDownload(f: File) {
  if (navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f], title: `${APP_NAME} backup` });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(f);
  const a = document.createElement('a');
  a.href = url;
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

type Sheet = { mode: 'closed' } | { mode: 'encrypt' } | { mode: 'decrypt'; env: EncryptedBackup };

function BackupSection() {
  const file = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState<Sheet>({ mode: 'closed' });
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const date = () => new Date().toISOString().slice(0, 10);
  const close = () => {
    setSheet({ mode: 'closed' });
    setPass('');
    setPass2('');
    setErr('');
    setBusy(false);
  };

  const doExport = async () => {
    const backup = await exportBackup(`${APP_NAME} ${VERSION.label}`);
    await shareOrDownload(
      saveFile(JSON.stringify(backup, null, 2), `bitpocket-backup-${date()}.json`),
    );
  };

  const doEncryptedExport = async () => {
    if (pass.length < 8) return setErr('Use at least 8 characters.');
    if (pass !== pass2) return setErr("The passphrases don't match.");
    setBusy(true);
    try {
      const backup = await exportBackup(`${APP_NAME} ${VERSION.label}`);
      const env = await encryptBackup(JSON.stringify(backup), pass);
      const f = saveFile(JSON.stringify(env, null, 2), `bitpocket-backup-${date()}.encrypted.json`);
      close();
      await shareOrDownload(f);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const restore = async (data: unknown) => {
    await importBackup(data);
    await loadUserData();
    toast('Backup restored. Settings apply after a reload.', 4000);
  };

  const doImport = async (f: File) => {
    try {
      const data: unknown = JSON.parse(await f.text());
      if (isEncryptedBackup(data)) setSheet({ mode: 'decrypt', env: data });
      else await restore(data);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't read that file.", 4000);
    }
  };

  const doDecrypt = async () => {
    if (sheet.mode !== 'decrypt') return;
    setBusy(true);
    try {
      const json = await decryptBackup(sheet.env, pass);
      close();
      await restore(JSON.parse(json));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const passField = (label: string, value: string, set: (v: string) => void, id: string) => (
    <div class="input-row">
      <label class="input-label" for={id}>
        {label}
      </label>
      <input
        id={id}
        class="input"
        style={{ width: '100%' }}
        type="password"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        spellcheck={false}
        value={value}
        onInput={(e) => {
          set((e.currentTarget as HTMLInputElement).value);
          setErr('');
        }}
      />
    </div>
  );

  return (
    <Section
      header="Backup"
      footer="Backups hold favourites, recent results, serial batches, timers, links, templates, contacts and settings. Never passwords. Encrypted backups use AES-256 with a key derived from your passphrase; if you forget it, the backup can't be opened."
    >
      <Row
        icon={<Upload size={20} aria-hidden="true" />}
        label="Export backup"
        detail="Plain JSON · share sheet or download"
        onClick={doExport}
      />
      <Row
        icon={<Lock size={20} aria-hidden="true" />}
        label="Export encrypted backup…"
        detail="Protected with a passphrase"
        onClick={() => setSheet({ mode: 'encrypt' })}
      />
      <Row
        icon={<Download size={20} aria-hidden="true" />}
        label="Restore from file…"
        detail="Plain or encrypted · replaces data on this device"
        onClick={() => file.current?.click()}
      />
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        class="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = (e.currentTarget as HTMLInputElement).files?.[0];
          if (f) void doImport(f);
          (e.currentTarget as HTMLInputElement).value = '';
        }}
      />
      <BottomSheet
        open={sheet.mode !== 'closed'}
        onClose={close}
        title={sheet.mode === 'decrypt' ? 'Unlock backup' : 'Encrypted backup'}
      >
        <div class="group" style={{ marginTop: '12px' }}>
          {passField('Passphrase', pass, setPass, 'bk-pass')}
          {sheet.mode === 'encrypt' && passField('Repeat passphrase', pass2, setPass2, 'bk-pass2')}
        </div>
        {err && (
          <p class="section-footer" role="alert" style={{ color: 'var(--fail)' }}>
            {err}
          </p>
        )}
        <p class="section-footer">
          {sheet.mode === 'decrypt'
            ? 'Enter the passphrase used when this backup was made.'
            : 'At least 8 characters. A few random words works well. It is never stored.'}
        </p>
        <button
          type="button"
          class="btn btn-primary btn-block"
          style={{ marginTop: '12px' }}
          disabled={busy || !pass}
          onClick={() => void (sheet.mode === 'decrypt' ? doDecrypt() : doEncryptedExport())}
        >
          {busy
            ? 'Working…'
            : sheet.mode === 'decrypt'
              ? 'Unlock and restore'
              : 'Encrypt and export'}
        </button>
      </BottomSheet>
    </Section>
  );
}
