/** Shared plain-text exporters: "Copy as ticket note" and "Copy as ITGlue note". */
import { APP_NAME } from '../app/brand';

export type Pairs = [label: string, value: string][];

export interface ExportDoc {
  title: string;
  inputs?: Pairs;
  results: Pairs | string;
  notes?: string;
  provider?: string;
  date?: Date;
}

export function formatDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}${tz ? ` (${tz})` : ''}`;
}

const pairsText = (p: Pairs, indent = '') => p.map(([k, v]) => `${indent}${k}: ${v}`).join('\n');
const resultsText = (r: Pairs | string, indent = '') =>
  typeof r === 'string'
    ? r
        .split('\n')
        .map((l) => indent + l)
        .join('\n')
    : pairsText(r, indent);

/** Compact note for a PSA ticket: one header line, then the facts. */
export function formatTicketNote(doc: ExportDoc): string {
  const lines = [`[${doc.title}] ${formatDate(doc.date ?? new Date())}`];
  if (doc.inputs?.length) lines.push(pairsText(doc.inputs));
  lines.push(resultsText(doc.results));
  if (doc.provider) lines.push(`Source: ${doc.provider}`);
  if (doc.notes?.trim()) lines.push(`Notes: ${doc.notes.trim()}`);
  return lines.filter(Boolean).join('\n');
}

/** Titled section for pasting into an ITGlue document. */
export function formatITGlueNote(doc: ExportDoc): string {
  const out = [
    doc.title,
    '='.repeat(Math.min(doc.title.length, 60)),
    `Date: ${formatDate(doc.date ?? new Date())}`,
  ];
  if (doc.inputs?.length) out.push('', 'Inputs', pairsText(doc.inputs, '  '));
  out.push('', 'Results', resultsText(doc.results, '  '));
  if (doc.provider) out.push('', `Source: ${doc.provider}`);
  if (doc.notes?.trim()) out.push('', 'Notes', `  ${doc.notes.trim()}`);
  out.push('', `Generated with ${APP_NAME}`);
  return out.join('\n');
}

/** Share through the iOS share sheet. Returns false if sharing isn't available or was cancelled. */
export async function shareText(title: string, text: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.share) return false;
  try {
    await navigator.share({ title, text });
    return true;
  } catch {
    return false;
  }
}
