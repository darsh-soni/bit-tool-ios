import { describe, expect, it } from 'vitest';
import { formatITGlueNote, formatTicketNote } from './export';

const date = new Date(2026, 10, 26, 9, 5);

describe('export', () => {
  it('formats a ticket note', () => {
    const t = formatTicketNote({
      title: 'DNS lookup',
      inputs: [['Domain', 'example.com']],
      results: [['MX', '10 mail.example.com']],
      provider: 'Cloudflare DNS',
      notes: ' checked ',
      date,
    });
    expect(t.split('\n')[0]).toMatch(/^\[DNS lookup\] 2026-11-26 09:05/);
    expect(t).toContain(
      'Domain: example.com\nMX: 10 mail.example.com\nSource: Cloudflare DNS\nNotes: checked',
    );
  });

  it('formats an ITGlue note with sections', () => {
    const t = formatITGlueNote({ title: 'Report', results: 'line 1\nline 2', date });
    expect(t).toMatch(/^Report\n======\nDate: 2026-11-26 09:05/);
    expect(t).toContain('Results\n  line 1\n  line 2');
    expect(t).not.toContain('Inputs');
    expect(t).toContain('Generated with BIT Pocket');
  });
});
