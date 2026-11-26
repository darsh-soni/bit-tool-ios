import { describe, expect, it } from 'vitest';
import { House } from 'lucide-preact';
import { TOOLS, buildRegistry, type ToolMeta } from './registry';

const meta = (id: string, extra: Partial<ToolMeta> = {}): { default: ToolMeta } => ({
  default: {
    id,
    name: id,
    aliases: [],
    tab: 'toolbox',
    icon: House,
    summary: '',
    offline: true,
    phase: 1,
    detects: [],
    ...extra,
  },
});

describe('registry', () => {
  it('marks tools with a view as available and sorts by order', () => {
    const view = async () => ({ default: () => null });
    const r = buildRegistry(
      {
        '../tools/b/meta.ts': meta('b', { order: 2 }),
        '../tools/a/meta.ts': meta('a', { order: 1 }),
      },
      { '../tools/b/view.tsx': view },
    );
    expect(r.map((t) => [t.id, t.available])).toEqual([
      ['a', false],
      ['b', true],
    ]);
  });

  it('rejects mismatched folders and reserved ids', () => {
    expect(() => buildRegistry({ '../tools/x/meta.ts': meta('y') }, {})).toThrow(/must match/);
    expect(() => buildRegistry({ '../tools/settings/meta.ts': meta('settings') }, {})).toThrow(
      /reserved/,
    );
  });

  it('real registry: unique ids, valid tabs, milestone 1 tools available', () => {
    const ids = TOOLS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TOOLS)
      expect(['home', 'network', 'field', 'toolbox', 'library']).toContain(t.tab);
    expect(TOOLS.find((t) => t.id === 'diagnostics')?.available).toBe(true);
    expect(TOOLS.find((t) => t.id === 'scan')?.available).toBe(true);
  });
});
