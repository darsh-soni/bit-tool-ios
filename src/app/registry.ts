/**
 * Tool registry. Each `src/tools/<id>/meta.ts` default-exports a ToolMeta. A folder with a
 * `view.tsx` is available; a meta-only folder is shown as "coming soon". Home grid, tabs,
 * search, routes and Paste & detect are all generated from this list.
 */
import type { ComponentType } from 'preact';
import type { LucideIcon } from 'lucide-preact';
import type { InputKind } from '../lib/detect';

export type TabId = 'home' | 'network' | 'field' | 'toolbox' | 'library';

export interface ToolMeta {
  id: string;
  name: string;
  aliases: string[];
  tab: TabId;
  icon: LucideIcon;
  summary: string;
  /** Works with no connection. */
  offline: boolean;
  /** Build phase from docs/PLAN.md. */
  phase: number;
  /** Input kinds from Paste & detect this tool accepts. */
  detects: InputKind[];
  /** Query param the tool reads its main input from (default "q"). */
  input?: string;
  /** Sort order within its tab. */
  order?: number;
  /** Group heading on the tab screen, e.g. "Lookups". Tools without one go under "More". */
  section?: string;
}

export interface Tool extends ToolMeta {
  available: boolean;
  load?: () => Promise<{ default: ComponentType }>;
}

const metas = import.meta.glob<{ default: ToolMeta }>('../tools/*/meta.ts', { eager: true });
const views = import.meta.glob<{ default: ComponentType }>('../tools/*/view.tsx');

const RESERVED = new Set(['', 'network', 'field', 'toolbox', 'library', 'settings', 'home']);

export function buildRegistry(
  m: Record<string, { default: ToolMeta }>,
  v: Record<string, () => Promise<{ default: ComponentType }>>,
): Tool[] {
  const tools: Tool[] = [];
  for (const [path, mod] of Object.entries(m)) {
    const meta = mod.default;
    const folder = path.split('/').slice(-2, -1)[0];
    if (folder !== meta.id)
      throw new Error(`Tool folder "${folder}" must match meta id "${meta.id}"`);
    if (RESERVED.has(meta.id)) throw new Error(`Tool id "${meta.id}" is reserved`);
    const load = v[path.replace(/meta\.ts$/, 'view.tsx')];
    tools.push({ ...meta, available: !!load, load });
  }
  return tools.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name));
}

export const TOOLS: Tool[] = buildRegistry(metas, views);
export const toolById = (id: string): Tool | undefined => TOOLS.find((t) => t.id === id);
export const toolsInTab = (tab: TabId): Tool[] => TOOLS.filter((t) => t.tab === tab);
/** Tools of a tab grouped by section, sections in the order their first tool appears. */
export function sectionsInTab(tab: TabId): { title: string; tools: Tool[] }[] {
  const out: { title: string; tools: Tool[] }[] = [];
  for (const t of toolsInTab(tab)) {
    const title = t.section ?? 'More';
    let g = out.find((x) => x.title === title);
    if (!g) out.push((g = { title, tools: [] }));
    g.tools.push(t);
  }
  return out;
}

export const toolHref = (t: Pick<ToolMeta, 'id'>) => `#/${t.id}`;
