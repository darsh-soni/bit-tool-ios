/** Site checklists: pure helpers (no DOM, no Dexie). */
import type { ExportDoc } from '../../lib/export';
import type { Checklist, ChecklistItem, ChecklistTemplate } from '../../lib/storage';

export type TemplateSeed = Omit<ChecklistTemplate, 'id' | 'order'>;

/** Generic starting templates, seeded once. No client names; edit freely on the device. */
export const DEFAULT_TEMPLATES: TemplateSeed[] = [
  {
    name: 'Site visit',
    items: [
      'Sign in at reception / site log',
      'Confirm the ticket scope with the contact on site',
      'Check internet: modem/ONT and firewall lights, WAN up',
      'Check switch and Wi-Fi access point status lights',
      'Check UPS: on mains, battery healthy, no alarms',
      'Check backup status (last good backup)',
      'Check RMM agent online for site devices',
      'Photograph any changes to racks or cabling',
      'Test the fix with the user',
      'Note serials of any hardware added or removed',
      'Tidy up: cables, boxes, packaging',
      'Debrief the contact and confirm next steps',
    ],
  },
  {
    name: 'New workstation setup',
    items: [
      'Record serial number and model',
      'Run OS updates to current',
      'Join Entra ID / domain; enrol in Intune if used',
      'Install RMM agent and confirm it checks in',
      'Install antivirus / EDR and confirm protected',
      'Install standard apps (Office, browser, PDF reader)',
      'Enable BitLocker / FileVault and escrow the recovery key',
      'Sign the user in to Outlook, Teams and OneDrive',
      'Map printers and network drives',
      'Migrate user data and browser bookmarks',
      'Check firmware / BIOS updates',
      'Asset tag applied and documented',
      'User signs in and confirms everything works',
    ],
  },
  {
    name: 'Server/network room check',
    items: [
      'Room temperature and airflow OK',
      'UPS on mains, load and runtime noted, self-test OK',
      'No alarms on servers (drive, PSU, fan LEDs)',
      'Storage / RAID healthy, free space noted',
      'Firewall up, firmware version noted',
      'Switches: no error lights, uplinks up',
      'Backup appliance / NAS healthy, last backup OK',
      'Cabling tidy, labels readable, no trip hazards',
      'Door locked; access limited to authorised staff',
      'No water, dust or stored boxes near equipment',
      'Photos of rack front and back',
    ],
  },
  {
    name: 'User onboarding',
    items: [
      'Confirm start date, role and manager',
      'Create account and assign licences',
      'Add to groups, shared mailboxes and Teams',
      'Set up MFA with the user',
      'Prepare device (see New workstation setup)',
      'Set up phone / extension and voicemail',
      'Grant access to line-of-business apps',
      'Building access card or keys arranged',
      'Walk through how to contact the helpdesk',
      'Security awareness training enrolled',
      'Document the user in ITGlue',
    ],
  },
  {
    name: 'User offboarding',
    items: [
      'Confirm last day and who approved it',
      'Block sign-in and revoke sessions',
      'Reset password; remove MFA methods',
      'Convert mailbox to shared or set forwarding as agreed',
      'Set automatic reply if requested',
      'Transfer OneDrive / files to the manager',
      'Remove from groups, apps and distribution lists',
      'Remove licences (after data is kept)',
      'Collect devices, keys, access cards',
      'Wipe or reassign devices; update asset records',
      'Remove or reassign phone extension',
      'Update ITGlue and close the ticket',
    ],
  },
];

export interface Progress {
  done: number;
  total: number;
  /** 0–100, rounded. */
  pct: number;
  text: string;
}

export function progress(items: ChecklistItem[]): Progress {
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  return {
    done,
    total,
    pct: total ? Math.round((done / total) * 100) : 0,
    text: total ? `${done} of ${total}` : 'No items',
  };
}

/** Trim, drop empty lines. Used for template items typed or pasted in. */
export function cleanItems(lines: string[]): string[] {
  return lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

export function newChecklist(
  opts: { name: string; site?: string; template?: Pick<ChecklistTemplate, 'id' | 'items'> },
  now: number,
): Omit<Checklist, 'id'> {
  const site = opts.site?.trim();
  return {
    name: opts.name.trim() || 'Checklist',
    ...(site ? { site } : {}),
    ...(opts.template?.id !== undefined ? { templateId: opts.template.id } : {}),
    items: cleanItems(opts.template?.items ?? []).map((text) => ({ text, done: false })),
    notes: '',
    created: now,
    updated: now,
  };
}

/** Copy with all ticks and notes cleared (reuse for the next site). */
export function duplicateChecklist(c: Checklist, now: number): Omit<Checklist, 'id'> {
  const copy: Omit<Checklist, 'id'> = {
    name: `${c.name} (copy)`,
    items: c.items.map((i) => ({ text: i.text, done: false })),
    notes: '',
    created: now,
    updated: now,
  };
  if (c.site) copy.site = c.site;
  if (c.templateId !== undefined) copy.templateId = c.templateId;
  return copy;
}

export function toggleItem(items: ChecklistItem[], i: number): ChecklistItem[] {
  return items.map((it, j) => (j === i ? { ...it, done: !it.done } : it));
}

export function setItemNote(items: ChecklistItem[], i: number, note: string): ChecklistItem[] {
  return items.map((it, j) => {
    if (j !== i) return it;
    const { note: _old, ...rest } = it;
    return note.trim() ? { ...rest, note } : rest;
  });
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x!);
  return next;
}

export function removeAt<T>(list: T[], i: number): T[] {
  return list.filter((_, j) => j !== i);
}

/** Template name suggestion: "Site visit · 2026-11-27". */
export function suggestName(templateName: string | undefined, now: number): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return `${templateName ?? 'Checklist'} · ${day}`;
}

/** Plain-text body: one line per item with ✓ / ✗ and an indented note. */
export function checklistText(c: Pick<Checklist, 'items'>): string {
  return c.items
    .map(
      (i) =>
        `${i.done ? '✓' : '✗'} ${i.text}${i.note?.trim() ? `\n    Note: ${i.note.trim()}` : ''}`,
    )
    .join('\n');
}

export function checklistDoc(c: Checklist): ExportDoc {
  const p = progress(c.items);
  const inputs: [string, string][] = [];
  if (c.site) inputs.push(['Site / ticket', c.site]);
  inputs.push(['Progress', `${p.text} done`]);
  return {
    title: c.name,
    inputs,
    results: checklistText(c) || '(no items)',
    notes: c.notes,
    date: new Date(c.updated),
  };
}
