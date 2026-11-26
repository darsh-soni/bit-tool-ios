/** Turn Paste & detect results into tool suggestions with the input prefilled. */
import { KIND_LABELS, type Detection, type InputKind } from '../lib/detect';
import { href } from './router';
import type { Tool } from './registry';

export interface Suggestion {
  detection: Detection;
  label: string;
  tools: { tool: Tool; href: string }[];
}

export function suggest(detections: Detection[], tools: Tool[]): Suggestion[] {
  const out: Suggestion[] = [];
  for (const d of detections) {
    const kinds: { kind: InputKind; value: string }[] = [{ kind: d.kind, value: d.value }];
    // Email addresses also feed domain tools with the domain part.
    if (d.kind === 'email')
      kinds.push({ kind: 'domain', value: d.value.slice(d.value.lastIndexOf('@') + 1) });
    const seen = new Set<string>();
    const matches: Suggestion['tools'] = [];
    for (const k of kinds) {
      for (const t of tools) {
        if (!t.detects.includes(k.kind) || seen.has(t.id)) continue;
        seen.add(t.id);
        matches.push({ tool: t, href: href(`/${t.id}`, { [t.input ?? 'q']: k.value }) });
      }
    }
    // Built tools first.
    matches.sort((a, b) => Number(b.tool.available) - Number(a.tool.available));
    out.push({ detection: d, label: KIND_LABELS[d.kind], tools: matches });
  }
  return out;
}
