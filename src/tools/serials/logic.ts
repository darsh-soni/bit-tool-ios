/** Serial capture exports: CSV, plain text and the JSON packing manifest. Pure, no DOM. */

export interface ItemLike {
  serial: string;
  model: string;
  mac?: string;
  notes?: string;
}

export interface BoxLike {
  name: string;
  items: ItemLike[];
}

export interface ManifestItem {
  model: string;
  serial: string;
  mac?: string;
  notes?: string;
}

export interface Manifest {
  shipment: string;
  boxes: { name: string; items: ManifestItem[] }[];
}

const clean = (s: string | undefined) => (s ?? '').trim();

/**
 * One CSV field (RFC 4180): quoted when it holds a comma, quote, CR/LF or edge spaces;
 * quotes doubled. Values starting with = + @ or a tab/CR get a leading apostrophe so a
 * spreadsheet doesn't run them as formulas.
 */
export function csvField(value: string | undefined): string {
  let v = value ?? '';
  if (/^[=+@\t\r]/.test(v)) v = `'${v}`;
  return /[",\r\n]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export const CSV_HEADER = ['Box', 'Model', 'Serial', 'MAC', 'Notes'];

/** CSV with CRLF line endings, one row per item, box name repeated. */
export function toCsv(boxes: BoxLike[]): string {
  const rows = [CSV_HEADER.join(',')];
  for (const b of boxes) {
    for (const i of b.items) {
      rows.push(
        [b.name, i.model, i.serial, i.mac, i.notes].map((v) => csvField(clean(v))).join(','),
      );
    }
  }
  return rows.join('\r\n') + '\r\n';
}

/** Exactly `{ shipment, boxes: [{ name, items: [{ model, serial, mac?, notes? }] }] }`. */
export function buildManifest(shipment: string, boxes: BoxLike[]): Manifest {
  return {
    shipment: clean(shipment),
    boxes: boxes.map((b) => ({
      name: clean(b.name),
      items: b.items.map((i) => {
        const out: ManifestItem = { model: clean(i.model), serial: clean(i.serial) };
        if (clean(i.mac)) out.mac = clean(i.mac);
        if (clean(i.notes)) out.notes = clean(i.notes);
        return out;
      }),
    })),
  };
}

export const manifestJson = (m: Manifest): string => JSON.stringify(m, null, 2) + '\n';

/** Readable list for a ticket, email or Notes. */
export function toText(shipment: string, boxes: BoxLike[]): string {
  const out: string[] = [];
  const total = boxes.reduce((n, b) => n + b.items.length, 0);
  if (clean(shipment)) out.push(`Shipment: ${clean(shipment)}`);
  out.push(
    `${boxes.length} box${boxes.length === 1 ? '' : 'es'}, ${total} item${total === 1 ? '' : 's'}`,
  );
  for (const b of boxes) {
    out.push('', `${clean(b.name)} (${b.items.length})`);
    b.items.forEach((i, n) => {
      const parts = [clean(i.model) || 'Item', `S/N ${clean(i.serial) || '-'}`];
      if (clean(i.mac)) parts.push(`MAC ${clean(i.mac)}`);
      let line = `${n + 1}. ${parts.join(' · ')}`;
      if (clean(i.notes)) line += ` (${clean(i.notes).replace(/\s*\n\s*/g, '; ')})`;
      out.push(line);
    });
  }
  return out.join('\n');
}

/** A safe file name stem: "Box 1 / Site" → "box-1-site". */
export function fileStem(name: string, fallback = 'serials'): string {
  const s = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || fallback;
}

/** Size that fits inside max×max keeping the aspect ratio; never upscales. */
export function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  if (w <= 0 || h <= 0) return { width: 0, height: 0 };
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.round(w * k), height: Math.round(h * k) };
}

/** Next default batch name: "Box 3" when "Box 1" and "Box 2" exist. */
export function nextBoxName(existing: string[]): string {
  let max = 0;
  for (const n of existing) {
    const m = /^box\s+(\d+)$/i.exec(n.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `Box ${max + 1}`;
}

/** Whether an item has anything worth saving. */
export const hasContent = (i: ItemLike): boolean =>
  !!(clean(i.serial) || clean(i.model) || clean(i.mac) || clean(i.notes));
