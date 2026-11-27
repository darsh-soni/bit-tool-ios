import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  Camera as CameraIcon,
  ChevronRight,
  ClipboardList,
  Copy,
  FileText,
  Image as ImageIcon,
  ImageUp,
  List,
  Package,
  Pencil,
  Plus,
  ScanLine,
  Share,
  Trash,
} from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { navigate } from '../../app/router';
import { recordResult } from '../../app/state';
import { copyText } from '../../app/clipboard';
import { toast } from '../../app/toast';
import { normaliseMac } from '../../lib/detect';
import { formatITGlueNote, formatTicketNote, type ExportDoc } from '../../lib/export';
import { db, type SerialBatch, type SerialItem } from '../../lib/storage';
import { BottomSheet, EmptyState, ResultRow, Row, Section, SegmentedControl } from '../../ui';
import { Camera } from '../scan/Camera';
import { decodeImage } from '../scan/engine';
import { useLive } from '../../app/useLive';
import { downscalePhoto, shareOrDownload } from './files';
import {
  buildManifest,
  fileStem,
  hasContent,
  manifestJson,
  nextBoxName,
  toCsv,
  toText,
  type BoxLike,
} from './logic';
import './style.css';

type Field = 'serial' | 'model' | 'mac' | 'notes';
type Draft = { serial: string; model: string; mac: string; notes: string; photo?: string };

const EMPTY: Draft = { serial: '', model: '', mac: '', notes: '' };
const LABELS: Record<Field, string> = {
  serial: 'Serial',
  model: 'Model',
  mac: 'MAC',
  notes: 'Notes',
};

const touch = (batchId: number) => db.serialBatches.update(batchId, { updated: Date.now() });

export default function SerialsView() {
  const [b] = useParam('b');
  const id = Number(b);
  return b && Number.isInteger(id) && id > 0 ? <BatchScreen id={id} /> : <BatchList />;
}

// ---------- Batch list ----------

function BatchList() {
  const batches = useLive(
    () => db.serialBatches.orderBy('updated').reverse().toArray(),
    [],
    null as SerialBatch[] | null,
  );
  const counts = useLive(
    async () => {
      const m = new Map<number, number>();
      await db.serialItems.each((i) => m.set(i.batchId, (m.get(i.batchId) ?? 0) + 1));
      return m;
    },
    [],
    new Map<number, number>(),
  );

  const create = async (name?: string) => {
    const now = Date.now();
    const id = await db.serialBatches.add({
      name: name ?? nextBoxName((batches ?? []).map((x) => x.name)),
      shipment: '',
      created: now,
      updated: now,
    });
    navigate('/serials', { b: String(id) });
  };

  return (
    <ToolScreen
      id="serials"
      actionBar={
        <button type="button" class="btn btn-primary" onClick={() => void create()}>
          <Plus size={18} aria-hidden="true" />
          New batch
        </button>
      }
    >
      {batches?.length === 0 && (
        <EmptyState
          icon={<Package size={44} aria-hidden="true" />}
          title="No batches yet"
          text="A batch is a box, a site visit or a shipment. Add serials, models, MACs and photos, then export CSV, text or a JSON packing manifest. Everything stays on this phone."
          sample="Box 1"
          onSample={() => void create('Box 1')}
        />
      )}
      {batches && batches.length > 0 && (
        <Section header="Batches">
          {batches.map((x) => {
            const n = counts.get(x.id!) ?? 0;
            return (
              <Row
                key={x.id}
                icon={<Package size={20} aria-hidden="true" />}
                label={x.name || 'Untitled'}
                detail={`${n} item${n === 1 ? '' : 's'}${x.shipment ? ` · ${x.shipment}` : ''} · ${new Date(x.updated).toLocaleDateString('en-CA')}`}
                href={`#/serials?b=${x.id}`}
                trailing={<ChevronRight size={18} aria-hidden="true" />}
              />
            );
          })}
        </Section>
      )}
    </ToolScreen>
  );
}

// ---------- One batch ----------

function FieldRow({
  field,
  value,
  onInput,
  onScan,
  inputRef,
  placeholder,
}: {
  field: Field;
  value: string;
  onInput: (v: string) => void;
  onScan: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  placeholder?: string;
}) {
  const id = `serials-${field}`;
  return (
    <div class="input-row">
      <label class="input-label" for={id}>
        {LABELS[field]}
      </label>
      <div class="input-wrap">
        <input
          ref={inputRef}
          id={id}
          class={`input${field === 'notes' ? '' : ' mono'}`}
          value={value}
          placeholder={placeholder}
          autocapitalize={field === 'notes' ? 'sentences' : 'characters'}
          autocorrect="off"
          spellcheck={false}
          autocomplete="off"
          enterKeyHint={field === 'notes' ? 'done' : 'next'}
          onInput={(e) => onInput((e.currentTarget as HTMLInputElement).value)}
        />
        <button
          type="button"
          class="btn btn-secondary btn-small"
          aria-label={`Scan into ${LABELS[field]}`}
          onClick={onScan}
        >
          <ScanLine size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function ScanSheet({
  target,
  onClose,
  onRead,
}: {
  target: Field | null;
  onClose: () => void;
  onRead: (text: string) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => setMsg(''), [target]);
  const photo = async (f: File) => {
    setMsg('');
    try {
      const codes = await decodeImage(f);
      if (codes[0]) onRead(codes[0].text);
      else setMsg('No barcode found in that photo. Try closer, with the code filling the frame.');
    } catch (e) {
      setMsg(`Couldn't read that photo: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  return (
    <BottomSheet
      open={target !== null}
      onClose={onClose}
      title={`Scan ${target ? LABELS[target] : ''}`}
    >
      <div class="stack" style={{ marginTop: '12px' }}>
        <Camera
          active={target !== null}
          onRead={(t) => onRead(t)}
          onStop={(r) => {
            if (r === 'hidden') onClose();
          }}
          hint="Hold the label inside the frame"
        />
        <button type="button" class="btn btn-secondary" onClick={() => file.current?.click()}>
          <ImageUp size={18} aria-hidden="true" />
          Use a photo instead
        </button>
        {msg && (
          <p class="section-footer" role="status">
            {msg}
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
            if (f) void photo(f);
            (e.currentTarget as HTMLInputElement).value = '';
          }}
        />
      </div>
    </BottomSheet>
  );
}

function PhotoPicker({
  photo,
  onChange,
}: {
  photo?: string;
  onChange: (dataUrl: string | undefined) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f: File) => {
    setBusy(true);
    try {
      onChange(await downscalePhoto(f));
    } catch (e) {
      toast(`Couldn't use that photo: ${e instanceof Error ? e.message : String(e)}`, 4000);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div class="input-row">
      <span class="input-label">Photo (optional)</span>
      <div class="serials-photo">
        {photo && <img src={photo} alt="Item photo" class="serials-thumb" />}
        <button
          type="button"
          class="btn btn-secondary btn-small"
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          <CameraIcon size={18} aria-hidden="true" />
          {busy ? 'Saving…' : photo ? 'Retake' : 'Add photo'}
        </button>
        {photo && (
          <button type="button" class="btn btn-plain btn-small" onClick={() => onChange(undefined)}>
            Remove
          </button>
        )}
      </div>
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
          if (f) void pick(f);
          (e.currentTarget as HTMLInputElement).value = '';
        }}
      />
    </div>
  );
}

/** Form for one item, shared by "Add item" and the edit sheet. */
function ItemForm({
  draft,
  setDraft,
  serialRef,
  scanSerial = 0,
}: {
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  serialRef?: RefObject<HTMLInputElement | null>;
  /** Bump to open the scanner for the serial field (the action-bar Scan button). */
  scanSerial?: number;
}) {
  const [target, setTarget] = useState<Field | null>(null);
  useEffect(() => {
    if (scanSerial) setTarget('serial');
  }, [scanSerial]);
  const [macOffer, setMacOffer] = useState<{ from: Field; raw: string; mac: string } | null>(null);
  const set = (f: Field) => (v: string) => setDraft((d) => ({ ...d, [f]: v }));

  const onRead = (text: string) => {
    const v = text.trim();
    const f = target;
    setTarget(null);
    if (!f) return;
    const mac = normaliseMac(v);
    if (f === 'mac') {
      setDraft((d) => ({ ...d, mac: mac ?? v }));
      return;
    }
    setDraft((d) => ({ ...d, [f]: v }));
    setMacOffer(mac ? { from: f, raw: v, mac } : null);
  };

  return (
    <>
      <FieldRow
        field="serial"
        value={draft.serial}
        onInput={set('serial')}
        onScan={() => setTarget('serial')}
        inputRef={serialRef}
        placeholder="Type or scan"
      />
      {macOffer && (
        <div class="row serials-offer" role="status">
          <span class="row-main t-subhead">
            <span class="mono">{macOffer.raw}</span> looks like a MAC address.
          </span>
          <button
            type="button"
            class="btn btn-secondary btn-small"
            onClick={() => {
              setDraft((d) => ({
                ...d,
                mac: macOffer.mac,
                [macOffer.from]: d[macOffer.from] === macOffer.raw ? '' : d[macOffer.from],
              }));
              setMacOffer(null);
            }}
          >
            Move to MAC
          </button>
          <button type="button" class="btn btn-plain btn-small" onClick={() => setMacOffer(null)}>
            Keep
          </button>
        </div>
      )}
      <FieldRow
        field="model"
        value={draft.model}
        onInput={set('model')}
        onScan={() => setTarget('model')}
        placeholder="Model or part number"
      />
      <FieldRow
        field="mac"
        value={draft.mac}
        onInput={set('mac')}
        onScan={() => setTarget('mac')}
        placeholder="aa:bb:cc:dd:ee:ff"
      />
      <FieldRow
        field="notes"
        value={draft.notes}
        onInput={set('notes')}
        onScan={() => setTarget('notes')}
      />
      <PhotoPicker photo={draft.photo} onChange={(p) => setDraft((d) => ({ ...d, photo: p }))} />
      <ScanSheet target={target} onClose={() => setTarget(null)} onRead={onRead} />
    </>
  );
}

function cleanDraft(d: Draft) {
  const mac = d.mac.trim();
  return {
    serial: d.serial.trim(),
    model: d.model.trim(),
    mac: mac ? (normaliseMac(mac) ?? mac) : undefined,
    notes: d.notes.trim() || undefined,
    photo: d.photo,
  };
}

function ItemSheet({ item, onClose }: { item: SerialItem | null; onClose: () => void }) {
  return (
    <BottomSheet open={!!item} onClose={onClose} title="Item">
      {item && <ItemEditor item={item} onClose={onClose} />}
    </BottomSheet>
  );
}

function ItemEditor({ item, onClose }: { item: SerialItem; onClose: () => void }) {
  const [draft, setDraftState] = useState<Draft>({
    serial: item.serial,
    model: item.model,
    mac: item.mac ?? '',
    notes: item.notes ?? '',
    photo: item.photo,
  });
  const setDraft = (fn: (d: Draft) => Draft) => setDraftState(fn);
  const remove = async () => {
    if (!confirm(`Delete ${item.serial || item.model || 'this item'}? This can't be undone.`))
      return;
    await db.serialItems.delete(item.id!);
    await touch(item.batchId);
    onClose();
    toast('Item deleted');
  };
  const save = async () => {
    if (!hasContent(draft)) {
      toast('Enter at least a serial or a model');
      return;
    }
    await db.serialItems.update(item.id!, cleanDraft(draft));
    await touch(item.batchId);
    onClose();
    toast('Saved');
  };
  return (
    <>
      <div class="serials-sheet-top">
        <button type="button" class="btn btn-destructive btn-small" onClick={() => void remove()}>
          <Trash size={18} aria-hidden="true" />
          Delete item
        </button>
      </div>
      <Section header="Copy">
        {item.serial && <ResultRow label="Serial" value={item.serial} />}
        {item.model && <ResultRow label="Model" value={item.model} mono={false} />}
        {item.mac && <ResultRow label="MAC" value={item.mac} />}
        {item.notes && <ResultRow label="Notes" value={item.notes} mono={false} />}
      </Section>
      <Section header="Edit">
        <ItemForm draft={draft} setDraft={setDraft} />
      </Section>
      <div class="pad">
        <button type="button" class="btn btn-primary btn-block" onClick={() => void save()}>
          Save changes
        </button>
      </div>
    </>
  );
}

function ItemRow({ item, n, onEdit }: { item: SerialItem; n: number; onEdit: () => void }) {
  const label = item.model || `Item ${n}`;
  const value = item.serial || item.mac || '(no serial)';
  return (
    <div class="row serials-item">
      <span class="serials-item-main">
        <ResultRow label={label} value={value} mono />
      </span>
      {item.photo && (
        <span class="muted" title="Has photo">
          <ImageIcon size={18} aria-hidden="true" />
          <span class="visually-hidden">Has photo</span>
        </span>
      )}
      <button
        type="button"
        class="icon-btn"
        aria-label={`Edit ${label} ${item.serial}`}
        onClick={onEdit}
      >
        <Pencil size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

function BatchScreen({ id }: { id: number }) {
  const batch = useLive(
    () => db.serialBatches.get(id),
    [id],
    null as SerialBatch | undefined | null,
  );
  const items = useLive(
    () => db.serialItems.where('batchId').equals(id).sortBy('at'),
    [id],
    [] as SerialItem[],
  );
  const [name, setName] = useState('');
  const [shipment, setShipment] = useState('');
  const [draft, setDraftState] = useState<Draft>(EMPTY);
  const setDraft = (fn: (d: Draft) => Draft) => setDraftState(fn);
  const [editing, setEditing] = useState<SerialItem | null>(null);
  const [exporting, setExporting] = useState(false);
  const [scanNext, setScanNext] = useState(0);
  const serialRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (batch) {
      setName(batch.name);
      setShipment(batch.shipment ?? '');
    }
  }, [batch?.id]);

  if (batch === null) return <ToolScreen id="serials">{null}</ToolScreen>;
  if (batch === undefined)
    return (
      <ToolScreen id="serials">
        <EmptyState
          icon={<Package size={44} aria-hidden="true" />}
          title="Batch not found"
          text="It may have been deleted."
        />
        <Section>
          <Row icon={<List size={20} aria-hidden="true" />} label="All batches" href="#/serials" />
        </Section>
      </ToolScreen>
    );

  const saveMeta = (patch: Partial<SerialBatch>) =>
    void db.serialBatches.update(id, { ...patch, updated: Date.now() });

  const add = async () => {
    if (!hasContent(draft)) {
      toast('Enter or scan at least a serial or a model');
      serialRef.current?.focus();
      return;
    }
    const c = cleanDraft(draft);
    const dup = c.serial && items.some((i) => i.serial.toLowerCase() === c.serial.toLowerCase());
    serialRef.current?.focus();
    // Keep the model for the next item: boxes are usually several of the same thing.
    setDraftState({ ...EMPTY, model: draft.model });
    await db.serialItems.add({ batchId: id, at: Date.now(), ...c });
    await touch(id);
    toast(dup ? 'Added (this serial is already in the batch)' : 'Added', dup ? 3500 : 1200);
    void recordResult({
      toolId: 'serials',
      title: `${batch.name}: ${items.length + 1} item${items.length ? 's' : ''}`,
      summary: c.serial ? `Last: ${c.serial}` : 'Serial capture',
      href: `#/serials?b=${id}`,
    });
  };

  const removeBatch = async () => {
    if (
      !confirm(
        `Delete "${batch.name}" and its ${items.length} item${items.length === 1 ? '' : 's'}? This can't be undone.`,
      )
    )
      return;
    await db.transaction('rw', db.serialBatches, db.serialItems, async () => {
      await db.serialItems.where('batchId').equals(id).delete();
      await db.serialBatches.delete(id);
    });
    toast('Batch deleted');
    navigate('/serials', undefined, { replace: true });
  };

  return (
    <ToolScreen
      id="serials"
      actions={
        <button
          type="button"
          class="icon-btn"
          aria-label="Delete this batch"
          onClick={() => void removeBatch()}
        >
          <Trash size={22} aria-hidden="true" />
        </button>
      }
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" onClick={() => setExporting(true)}>
            <Share size={18} aria-hidden="true" />
            Export
          </button>
          <button type="button" class="btn btn-secondary" onClick={() => setScanNext((n) => n + 1)}>
            <ScanLine size={18} aria-hidden="true" />
            Scan
          </button>
          <button type="button" class="btn btn-primary" onClick={() => void add()}>
            <Plus size={18} aria-hidden="true" />
            Add
          </button>
        </>
      }
    >
      <Section>
        <Row icon={<List size={20} aria-hidden="true" />} label="All batches" href="#/serials" />
        <div class="input-row">
          <label class="input-label" for="serials-name">
            Batch name
          </label>
          <input
            id="serials-name"
            class="input"
            value={name}
            placeholder="Box 1"
            autocomplete="off"
            onInput={(e) => {
              const v = (e.currentTarget as HTMLInputElement).value;
              setName(v);
              saveMeta({ name: v });
            }}
          />
        </div>
        <div class="input-row">
          <label class="input-label" for="serials-shipment">
            Shipment (used in the manifest)
          </label>
          <input
            id="serials-shipment"
            class="input"
            value={shipment}
            placeholder="Ticket 12345"
            autocomplete="off"
            onInput={(e) => {
              const v = (e.currentTarget as HTMLInputElement).value;
              setShipment(v);
              saveMeta({ shipment: v });
            }}
          />
        </div>
      </Section>

      <Section header="Add item" footer="Type or tap the scan button next to a field.">
        <ItemForm draft={draft} setDraft={setDraft} serialRef={serialRef} scanSerial={scanNext} />
      </Section>

      {items.length === 0 ? (
        <EmptyState
          title="No items yet"
          text="Added items appear here. Tap one to copy its serial."
        />
      ) : (
        <Section
          header={`Items (${items.length})`}
          footer="Tap to copy the serial; the pencil edits."
        >
          {[...items].reverse().map((i) => (
            <ItemRow key={i.id} item={i} n={items.indexOf(i) + 1} onEdit={() => setEditing(i)} />
          ))}
        </Section>
      )}

      <ItemSheet item={editing} onClose={() => setEditing(null)} />
      <BottomSheet open={exporting} onClose={() => setExporting(false)} title="Export">
        <ExportPanel batch={batch} onDone={() => setExporting(false)} />
      </BottomSheet>
    </ToolScreen>
  );
}

// ---------- Export ----------

type Scope = 'box' | 'shipment';

function ExportPanel({ batch, onDone }: { batch: SerialBatch; onDone: () => void }) {
  const key = (batch.shipment ?? '').trim().toLowerCase();
  const data = useLive(
    async () => {
      const all = key
        ? (await db.serialBatches.toArray()).filter(
            (b) => (b.shipment ?? '').trim().toLowerCase() === key,
          )
        : [batch];
      all.sort((a, b) => a.created - b.created);
      const boxes: BoxLike[] = [];
      for (const b of all) {
        boxes.push({
          name: b.name,
          items: await db.serialItems.where('batchId').equals(b.id!).sortBy('at'),
        });
      }
      return { all, boxes };
    },
    [batch.id, key],
    null as { all: SerialBatch[]; boxes: BoxLike[] } | null,
  );
  const [scope, setScope] = useState<Scope>('box');
  if (!data) return null;
  const multi = data.all.length > 1;
  const idx = data.all.findIndex((b) => b.id === batch.id);
  const boxes = scope === 'shipment' && multi ? data.boxes : [data.boxes[idx] ?? data.boxes[0]!];
  const shipment = (batch.shipment ?? '').trim() || batch.name;
  const stem = fileStem(scope === 'shipment' && multi ? shipment : batch.name);
  const text = toText(batch.shipment ?? '', boxes);
  const count = boxes.reduce((n, b) => n + b.items.length, 0);
  const doc: ExportDoc = {
    title: `Serials: ${scope === 'shipment' && multi ? shipment : batch.name}`,
    results: text,
  };

  const send = async (name: string, type: string, body: string) => {
    const r = await shareOrDownload(name, type, body);
    if (r !== 'cancelled') onDone();
    if (r === 'downloaded') toast(`Saved ${name}. Use Safari's Share button to send it.`, 4000);
  };

  return (
    <div class="stack" style={{ marginTop: '12px' }}>
      {multi && (
        <SegmentedControl<Scope>
          label="Export scope"
          options={[
            { value: 'box', label: 'This batch' },
            { value: 'shipment', label: `Shipment (${data.all.length})` },
          ]}
          value={scope}
          onChange={setScope}
        />
      )}
      <p class="t-footnote muted" style={{ margin: 0 }}>
        {count} item{count === 1 ? '' : 's'}
        {multi && scope === 'box'
          ? ` · ${data.all.length} batches share the shipment "${batch.shipment}"`
          : ''}
        . Photos aren't included in exports.
      </p>
      <div class="group">
        <Row
          icon={<FileText size={20} aria-hidden="true" />}
          label="Share CSV"
          detail={`${stem}.csv · Excel, Numbers`}
          onClick={() => void send(`${stem}.csv`, 'text/csv', toCsv(boxes))}
        />
        <Row
          icon={<Package size={20} aria-hidden="true" />}
          label="Share JSON manifest"
          detail={`${stem}.json · { shipment, boxes }`}
          onClick={() =>
            void send(
              `${stem}.json`,
              'application/json',
              manifestJson(buildManifest(shipment, boxes)),
            )
          }
        />
        <Row
          icon={<FileText size={20} aria-hidden="true" />}
          label="Share text file"
          detail={`${stem}.txt`}
          onClick={() => void send(`${stem}.txt`, 'text/plain', text + '\n')}
        />
      </div>
      <div class="group">
        <Row
          icon={<Copy size={20} aria-hidden="true" />}
          label="Copy as text"
          onClick={() => {
            onDone();
            void copyText(text);
          }}
        />
        <Row
          icon={<ClipboardList size={20} aria-hidden="true" />}
          label="Copy as ticket note"
          onClick={() => {
            onDone();
            void copyText(formatTicketNote(doc));
          }}
        />
        <Row
          icon={<FileText size={20} aria-hidden="true" />}
          label="Copy as ITGlue note"
          onClick={() => {
            onDone();
            void copyText(formatITGlueNote(doc));
          }}
        />
      </div>
    </div>
  );
}
