import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../lib/storage';
import {
  DEFAULT_TEMPLATES,
  fillTemplate,
  isRemembered,
  labelFor,
  mailtoHref,
  missing,
  placeholders,
  rememberable,
  splitSubject,
  tokenize,
  validateTemplate,
} from './logic';
import {
  addTemplate,
  deleteTemplate,
  listTemplates,
  loadRemembered,
  saveRemembered,
  updateTemplate,
} from './store';

describe('tokenize / placeholders', () => {
  it('finds unique placeholders in order of first appearance', () => {
    expect(placeholders('Hi {first_name}, {tech_name} here. Bye {first_name}. {eta}')).toEqual([
      'first_name',
      'tech_name',
      'eta',
    ]);
  });

  it('treats {{ and }} as literal braces', () => {
    expect(placeholders('{{not_a_placeholder}} and {real}')).toEqual(['real']);
    expect(fillTemplate('JSON: {{"a": {n}}}', { n: '1' })).toBe('JSON: {"a": 1}');
  });

  it('ignores things that are not placeholders', () => {
    expect(placeholders('{ spaced } {1abc} {} {a b} {ok-name} {x_1}')).toEqual(['ok-name', 'x_1']);
    expect(fillTemplate('{ spaced } {}', {})).toBe('{ spaced } {}');
  });

  it('merges adjacent text segments', () => {
    expect(tokenize('a {{ b }} c')).toEqual([{ kind: 'text', text: 'a { b } c' }]);
    expect(tokenize('{x}!')).toEqual([
      { kind: 'ph', name: 'x' },
      { kind: 'text', text: '!' },
    ]);
  });

  it('handles empty input', () => {
    expect(placeholders('')).toEqual([]);
    expect(fillTemplate('', {})).toBe('');
  });
});

describe('fillTemplate', () => {
  it('fills known values and leaves blanks and unknowns visible', () => {
    const body = 'Hi {first_name}, ETA {eta}. {tech_name}';
    expect(fillTemplate(body, { first_name: 'Sam', eta: '  ', other: 'x' })).toBe(
      'Hi Sam, ETA {eta}. {tech_name}',
    );
    expect(missing(body, { first_name: 'Sam', eta: ' ' })).toEqual(['eta', 'tech_name']);
  });

  it('does not re-expand placeholders inside values', () => {
    expect(fillTemplate('{a} {b}', { a: '{b}', b: 'B' })).toBe('{b} B');
  });

  it('inserts values verbatim (no $-pattern surprises)', () => {
    expect(fillTemplate('{x}', { x: '$& $1 $$' })).toBe('$& $1 $$');
  });
});

describe('helpers', () => {
  it('labelFor', () => {
    expect(labelFor('tech_name')).toBe('Tech name');
    expect(labelFor('eta')).toBe('ETA');
    expect(labelFor('next_update')).toBe('Next update');
    expect(labelFor('sign-in_url')).toBe('Sign in URL');
    expect(labelFor('ticket_id')).toBe('Ticket ID');
  });

  it('remembers only non-sensitive sender values', () => {
    for (const n of ['tech_name', 'tech_phone', 'company', 'helpdesk_contact', 'my_title'])
      expect(isRemembered(n)).toBe(true);
    for (const n of [
      'first_name',
      'eta',
      'temp_password',
      'tech_password',
      'helpdesk_pin',
      'tech_mfa_code',
      'my_api_key',
    ])
      expect(isRemembered(n)).toBe(false);
    expect(rememberable({ tech_name: ' Alex ', first_name: 'Sam', team: '' })).toEqual({
      tech_name: 'Alex',
    });
  });

  it('splitSubject', () => {
    expect(splitSubject('Subject: Hello\n\nBody\nmore')).toEqual({
      subject: 'Hello',
      body: 'Body\nmore',
    });
    expect(splitSubject('subject:Hi\r\nBody')).toEqual({ subject: 'Hi', body: 'Body' });
    expect(splitSubject('No subject here')).toEqual({ body: 'No subject here' });
    expect(splitSubject('Body\nSubject: later')).toEqual({ body: 'Body\nSubject: later' });
  });

  it('mailtoHref encodes subject and CRLF body', () => {
    expect(mailtoHref('A & B', 'Line 1\nLine 2')).toBe(
      'mailto:?subject=A%20%26%20B&body=Line%201%0D%0ALine%202',
    );
    expect(mailtoHref(undefined, 'x')).toBe('mailto:?body=x');
  });

  it('validateTemplate', () => {
    expect(validateTemplate({ name: ' ', body: '' })).toEqual({
      name: 'Enter a name.',
      body: 'Write the message.',
    });
    expect(validateTemplate({ name: 'A', body: 'B' })).toEqual({});
  });
});

describe('default templates', () => {
  it('cover the six examples, sign off with {tech_name} and stay generic', () => {
    expect(DEFAULT_TEMPLATES.map((t) => t.name)).toEqual([
      'Password reset notice',
      'New user welcome',
      'How to report a phishing email',
      'Outage notice',
      'On my way (ETA)',
      'Ticket closure',
    ]);
    for (const t of DEFAULT_TEMPLATES) {
      expect(placeholders(t.body)).toContain('tech_name');
      expect(t.body.length).toBeLessThan(700);
      // Never ask for a password to be pasted into a message.
      expect(placeholders(t.body).some((n) => /pass/i.test(n))).toBe(false);
      expect(t.body).not.toMatch(/https?:\/\//);
    }
  });
});

describe('store', () => {
  const mem = new Map<string, string>();
  beforeEach(async () => {
    mem.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
      key: (i: number) => [...mem.keys()][i] ?? null,
      get length() {
        return mem.size;
      },
    });
    await db.templates.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('seeds once on first run', async () => {
    const list = await listTemplates();
    expect(list).toHaveLength(DEFAULT_TEMPLATES.length);
    await Promise.all(list.map((t) => deleteTemplate(t.id!)));
    expect(await listTemplates()).toEqual([]);
  });

  it('adds and updates', async () => {
    await listTemplates();
    const id = await addTemplate({ name: ' Mine ', body: 'Hi {x}\n\n' });
    await updateTemplate(id, { name: 'Mine 2', body: 'Yo {y}' });
    const t = (await listTemplates()).at(-1)!;
    expect(t).toMatchObject({ id, name: 'Mine 2', body: 'Yo {y}' });
  });

  it('remembers sender values only', () => {
    saveRemembered({ tech_name: 'Alex', first_name: 'Sam', temp_password: 'nope' });
    expect(loadRemembered()).toEqual({ tech_name: 'Alex' });
    expect(mem.get('bitpocket:templates-values')).not.toMatch(/Sam|nope/);
    saveRemembered({ helpdesk_contact: '555-0100' });
    expect(loadRemembered()).toEqual({ tech_name: 'Alex', helpdesk_contact: '555-0100' });
    mem.set('bitpocket:templates-values', '{not json');
    expect(loadRemembered()).toEqual({});
  });
});
