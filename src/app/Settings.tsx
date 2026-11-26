import { useEffect, useRef, useState } from 'preact/hooks';
import {
  Download,
  ExternalLink,
  RefreshCw,
  Stethoscope,
  Upload,
  Package,
  HardDrive,
} from 'lucide-preact';
import { Screen, Section, Row, SegmentedControl } from '../ui';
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

function BackupSection() {
  const file = useRef<HTMLInputElement>(null);
  const doExport = async () => {
    const backup = await exportBackup(`${APP_NAME} ${VERSION.label}`);
    const json = JSON.stringify(backup, null, 2);
    const name = `bitpocket-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const f = new File([json], name, { type: 'application/json' });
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
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const doImport = async (f: File) => {
    try {
      await importBackup(JSON.parse(await f.text()));
      await loadUserData();
      toast('Backup restored. Settings apply after a reload.', 4000);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't read that file.", 4000);
    }
  };
  return (
    <Section
      header="Backup"
      footer="Backups are plain JSON (favourites, recent results, settings). They never contain passwords."
    >
      <Row
        icon={<Upload size={20} aria-hidden="true" />}
        label="Export backup"
        detail="Share sheet, or download"
        onClick={doExport}
      />
      <Row
        icon={<Download size={20} aria-hidden="true" />}
        label="Restore from file…"
        detail="Replaces data on this device"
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
    </Section>
  );
}
