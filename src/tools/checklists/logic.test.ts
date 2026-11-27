import { describe, expect, it } from 'vitest';
import type { Checklist } from '../../lib/storage';
import { formatITGlueNote, formatTicketNote } from '../../lib/export';
import {
  DEFAULT_TEMPLATES,
  checklistDoc,
  checklistText,
  cleanItems,
  duplicateChecklist,
  moveItem,
  newChecklist,
  progress,
  removeAt,
  setItemNote,
  suggestName,
  toggleItem,
} from './logic';

const NOW = new Date(2026, 10, 27, 9, 30).getTime();

describe('default templates', () => {
  it('has the five generic templates with 8–15 items each', () => {
    expect(DEFAULT_TEMPLATES.map((t) => t.name)).toEqual([
      'Site visit',
      'New workstation setup',
      'Server/network room check',
      'User onboarding',
      'User offboarding',
    ]);
    for (const t of DEFAULT_TEMPLATES) {
      expect(t.items.length).toBeGreaterThanOrEqual(8);
      expect(t.items.length).toBeLessThanOrEqual(15);
      expect(cleanItems(t.items)).toEqual(t.items);
      expect(new Set(t.items).size).toBe(t.items.length);
    }
  });
});

describe('progress', () => {
  it('counts done items and formats "x of y"', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ text: `i${i}`, done: i < 7 }));
    expect(progress(items)).toEqual({ done: 7, total: 12, pct: 58, text: '7 of 12' });
  });
  it('handles an empty list', () => {
    expect(progress([])).toEqual({ done: 0, total: 0, pct: 0, text: 'No items' });
  });
  it('is 100 when all done', () => {
    expect(progress([{ text: 'a', done: true }]).pct).toBe(100);
  });
});

describe('newChecklist', () => {
  it('builds from a template with unticked items', () => {
    const c = newChecklist(
      { name: ' Visit ', site: ' #12345 ', template: { id: 4, items: ['A', ' ', 'B  c'] } },
      NOW,
    );
    expect(c).toEqual({
      name: 'Visit',
      site: '#12345',
      templateId: 4,
      items: [
        { text: 'A', done: false },
        { text: 'B c', done: false },
      ],
      notes: '',
      created: NOW,
      updated: NOW,
    });
  });
  it('builds a blank one and names it when empty', () => {
    const c = newChecklist({ name: '', site: '' }, NOW);
    expect(c.name).toBe('Checklist');
    expect(c.items).toEqual([]);
    expect('site' in c).toBe(false);
    expect('templateId' in c).toBe(false);
  });
});

describe('item edits', () => {
  const items = [
    { text: 'a', done: false },
    { text: 'b', done: true, note: 'x' },
  ];
  it('toggles one item without mutating', () => {
    const next = toggleItem(items, 0);
    expect(next[0]!.done).toBe(true);
    expect(items[0]!.done).toBe(false);
    expect(next[1]).toBe(items[1]);
  });
  it('sets and clears notes', () => {
    expect(setItemNote(items, 0, 'hello')[0]).toEqual({ text: 'a', done: false, note: 'hello' });
    expect(setItemNote(items, 1, '  ')[1]).toEqual({ text: 'b', done: true });
  });
  it('moves and removes', () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    const same = [1, 2];
    expect(moveItem(same, 0, 5)).toBe(same);
    expect(removeAt([1, 2, 3], 1)).toEqual([1, 3]);
  });
  it('cleans pasted lines', () => {
    expect(cleanItems(['  one ', '', 'two\tthree', '   '])).toEqual(['one', 'two three']);
  });
});

describe('duplicateChecklist', () => {
  it('clears ticks and notes, keeps site and template', () => {
    const c: Checklist = {
      id: 3,
      name: 'Room check',
      site: 'Main office',
      templateId: 2,
      items: [{ text: 'UPS', done: true, note: 'on battery' }],
      notes: 'all good',
      created: 1,
      updated: 2,
    };
    expect(duplicateChecklist(c, NOW)).toEqual({
      name: 'Room check (copy)',
      site: 'Main office',
      templateId: 2,
      items: [{ text: 'UPS', done: false }],
      notes: '',
      created: NOW,
      updated: NOW,
    });
  });
});

describe('suggestName', () => {
  it('uses the template and local date', () => {
    expect(suggestName('Site visit', NOW)).toBe('Site visit · 2026-11-27');
    expect(suggestName(undefined, NOW)).toBe('Checklist · 2026-11-27');
  });
});

describe('export', () => {
  const c: Checklist = {
    id: 1,
    name: 'Site visit · 2026-11-27',
    site: 'Ticket 12345',
    items: [
      { text: 'Check UPS', done: true },
      { text: 'Check backups', done: false, note: 'Job failed last night' },
    ],
    notes: 'Follow up tomorrow',
    created: NOW,
    updated: NOW,
  };
  it('marks items with ✓ and ✗ and indents notes', () => {
    expect(checklistText(c)).toBe('✓ Check UPS\n✗ Check backups\n    Note: Job failed last night');
  });
  it('produces an ITGlue note and a ticket note', () => {
    const doc = checklistDoc(c);
    expect(doc.inputs).toEqual([
      ['Site / ticket', 'Ticket 12345'],
      ['Progress', '1 of 2 done'],
    ]);
    const it = formatITGlueNote(doc);
    expect(it).toContain('Site visit · 2026-11-27\n=');
    expect(it).toContain('  ✓ Check UPS');
    expect(it).toContain('Notes\n  Follow up tomorrow');
    const tn = formatTicketNote(doc);
    expect(tn.startsWith('[Site visit · 2026-11-27] 2026-11-27 09:30')).toBe(true);
    expect(tn).toContain('✗ Check backups');
  });
  it('handles an empty checklist', () => {
    expect(checklistDoc({ ...c, items: [] }).results).toBe('(no items)');
  });
});
