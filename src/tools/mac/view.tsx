import { useEffect, useRef, useState } from 'preact/hooks';
import { Cpu, Download, WifiOff } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { recordResult } from '../../app/state';
import { copyText } from '../../app/clipboard';
import {
  Section,
  InputRow,
  ResultRow,
  Row,
  EmptyState,
  StatusPill,
  ExportButton,
  Loading,
} from '../../ui';
import {
  OUI_PACK,
  PackOfflineError,
  formatBytes,
  isPackCached,
  loadPackText,
} from '../../lib/packs';
import type { ExportDoc, Pairs } from '../../lib/export';
import {
  formatPrefix,
  lookupVendor,
  macFlags,
  macFormats,
  parseMacInput,
  parseOuiPack,
  type VendorHit,
} from './logic';

/** Parsed once per session. */
let ouiPromise: Promise<Map<string, string>> | null = null;
function loadOui(): Promise<Map<string, string>> {
  ouiPromise ??= loadPackText(OUI_PACK).then(parseOuiPack);
  ouiPromise.catch(() => (ouiPromise = null));
  return ouiPromise;
}

type PackState =
  | { s: 'checking' }
  | { s: 'loading' }
  | { s: 'ready'; map: Map<string, string> }
  | { s: 'offline' }
  | { s: 'error'; message: string };

const SIZE = `~${formatBytes(OUI_PACK.approxBytes ?? 0)}`;

export default function MacView() {
  const [q, setQ] = useParam('q');
  const input = parseMacInput(q);
  const [pack, setPack] = useState<PackState>({ s: 'checking' });
  const recorded = useRef('');

  const load = () => {
    setPack({ s: 'loading' });
    loadOui().then(
      (map) => setPack({ s: 'ready', map }),
      (e: unknown) =>
        setPack(
          e instanceof PackOfflineError
            ? { s: 'offline' }
            : { s: 'error', message: e instanceof Error ? e.message : String(e) },
        ),
    );
  };

  // Load the vendor list on first use: straight away when saved, otherwise once there's
  // something to look up (and a connection).
  useEffect(() => {
    if (pack.s !== 'checking') return;
    void isPackCached(OUI_PACK).then(
      (cached) => {
        if (cached || input.kind !== 'invalid') load();
        else setPack(navigator.onLine === false ? { s: 'offline' } : { s: 'checking' });
      },
      () => load(),
    );
  }, [input.kind]);

  const hex = input.kind === 'invalid' ? '' : input.hex;
  const hit: VendorHit | null = pack.s === 'ready' && hex ? lookupVendor(pack.map, hex) : null;
  const flags = input.kind === 'mac' ? macFlags(input.hex) : null;
  const fmts = input.kind === 'mac' ? macFormats(input.mac) : null;

  useEffect(() => {
    if (input.kind === 'invalid' || pack.s !== 'ready' || recorded.current === hex) return;
    recorded.current = hex;
    void recordResult({
      toolId: 'mac',
      title: `MAC ${input.kind === 'mac' ? input.mac : formatPrefix(hex)}`,
      summary: flags?.local ? 'Randomised (private) address' : (hit?.vendor ?? 'Unknown vendor'),
      href: `#/mac?q=${encodeURIComponent(q.trim())}`,
    });
  }, [hex, pack.s]);

  const vendorText = flags?.local
    ? 'None: randomised / locally administered'
    : hit
      ? hit.vendor
      : pack.s === 'ready'
        ? 'Not in the IEEE registry'
        : '';

  const doc = (): ExportDoc | null => {
    if (input.kind === 'invalid') return null;
    const rows: Pairs = [];
    if (fmts)
      rows.push(
        ['Colon', fmts.colon],
        ['Dash', fmts.dash],
        ['Cisco', fmts.cisco],
        ['Bare hex', fmts.bare],
      );
    if (vendorText) rows.push(['Vendor', vendorText]);
    if (hit) rows.push(['Prefix', `${formatPrefix(hit.prefix)} (${hit.block})`]);
    if (flags) {
      rows.push(['Locally administered', flags.local ? 'Yes (randomised/private)' : 'No']);
      rows.push(['Multicast', flags.multicast ? (flags.broadcast ? 'Broadcast' : 'Yes') : 'No']);
    }
    return {
      title: `MAC lookup: ${fmts?.colon ?? formatPrefix(hex)}`,
      inputs: [['Input', q.trim()]],
      results: rows,
      provider: 'IEEE OUI registry (offline copy)',
    };
  };

  return (
    <ToolScreen
      id="mac"
      actionBar={
        <>
          <ExportButton doc={doc} />
          <button
            type="button"
            class="btn btn-primary"
            disabled={!fmts}
            onClick={() => fmts && void copyText(fmts.colon)}
          >
            Copy aa:bb:cc…
          </button>
        </>
      }
    >
      <Section>
        <InputRow
          label="MAC address or OUI"
          value={q}
          onInput={setQ}
          placeholder="aa:bb:cc:dd:ee:ff"
          enterKeyHint="done"
        />
      </Section>

      {!q.trim() && (
        <EmptyState
          icon={<Cpu size={40} aria-hidden="true" />}
          title="MAC lookup"
          text="Any format: aa:bb:cc:dd:ee:ff, AA-BB-CC-DD-EE-FF, aabb.ccdd.eeff or bare hex. Vendor lookup works offline once the list is saved."
          sample="00:00:0c:12:34:56"
          onSample={() => setQ('00:00:0c:12:34:56')}
        />
      )}
      {q.trim() && input.kind === 'invalid' && (
        <p class="section-footer" role="alert">
          Enter 12 hex digits (any of the four formats), or a 6-digit OUI prefix.
        </p>
      )}

      {input.kind !== 'invalid' && (
        <Section header="Vendor">
          {pack.s === 'ready' || flags?.local ? (
            <>
              <ResultRow label="Vendor" value={vendorText || '…'} mono={false} />
              {hit && (
                <ResultRow label={`Prefix · ${hit.block}`} value={formatPrefix(hit.prefix)} />
              )}
            </>
          ) : pack.s === 'loading' || pack.s === 'checking' ? (
            <Loading label="Loading the vendor list…" />
          ) : pack.s === 'offline' ? (
            <Row
              icon={<WifiOff size={20} aria-hidden="true" />}
              label={`Download vendor list (${SIZE})`}
              detail="Not saved yet, and you're offline. Connect once and tap Retry; after that it works offline. Formats and flags below already work."
              trailing={
                <button type="button" class="btn btn-secondary btn-small" onClick={load}>
                  Retry
                </button>
              }
            />
          ) : (
            <Row
              icon={<Download size={20} aria-hidden="true" />}
              label={`Download vendor list (${SIZE})`}
              detail={pack.message}
              onClick={load}
            />
          )}
        </Section>
      )}

      {fmts && (
        <Section header="Formats" footer="Tap a row to copy.">
          <ResultRow label="Colon (lower case)" value={fmts.colon} />
          <ResultRow label="Dash (Windows)" value={fmts.dash} />
          <ResultRow label="Dotted (Cisco)" value={fmts.cisco} />
          <ResultRow label="Bare hex" value={fmts.bare} />
        </Section>
      )}

      {flags && (
        <Section
          header="Address type"
          footer={
            flags.local && !flags.multicast
              ? 'iPhone (Private Wi-Fi Address), Android (randomised MAC) and Windows (random hardware addresses) make up a different MAC per network, so it has no vendor. To see the real one on an iPhone: Settings › Wi-Fi › (i) next to the network › turn off Private Wi-Fi Address. On Android: the network’s settings › Privacy › Use device MAC.'
              : undefined
          }
        >
          <Row
            label="Locally administered"
            detail={
              flags.local
                ? 'Set by software, usually a randomised (private) address.'
                : 'Burned in by the manufacturer (universally administered).'
            }
            trailing={
              <StatusPill
                status={flags.local ? 'warn' : 'ok'}
                label={flags.local ? 'Randomised' : 'Vendor'}
              />
            }
          />
          <Row
            label="Multicast"
            detail={
              flags.broadcast
                ? 'Broadcast address (every device on the segment).'
                : flags.multicast
                  ? 'A group address, not a single device.'
                  : 'Unicast: a single device.'
            }
            trailing={
              <StatusPill
                status="info"
                label={flags.broadcast ? 'Broadcast' : flags.multicast ? 'Multicast' : 'Unicast'}
              />
            }
          />
        </Section>
      )}
    </ToolScreen>
  );
}
