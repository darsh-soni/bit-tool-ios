import { describe, expect, it } from 'vitest';
import type { ClientCard } from '../../lib/storage';
import { formatITGlueNote } from '../../lib/export';
import {
  SAMPLE_CARD,
  cardDoc,
  cleanDraft,
  emptyDraft,
  looksLikeSecret,
  mailHref,
  normaliseUrl,
  searchCards,
  secretWarnings,
  telHref,
  toDraft,
  validateDraft,
} from './logic';

describe('looksLikeSecret', () => {
  it.each([
    ['Admin password: hunter2', 'password'],
    ['password=abc', 'password'],
    ['the password is on the sticky note', 'password'],
    ['Passwd: x', 'password'],
    ['pw=Summer2026', 'password'],
    ['PW: abc', 'password'],
    ['pwd for the NAS', 'password'],
    ['Passcode: 1234', 'password'],
    ['Wi-Fi key: abcdefgh', 'Wi-Fi key or PIN'],
    ['PSK=abc', 'Wi-Fi key or PIN'],
    ['alarm PIN: 4321', 'Wi-Fi key or PIN'],
    ['API key: sk_live_x', 'key or token'],
    ['client secret = abc', 'key or token'],
    ['token: eyJ...', 'key or token'],
    ['BitLocker key in drawer', 'recovery key or MFA code'],
    ['backup codes printed', 'recovery key or MFA code'],
    ['-----BEGIN OPENSSH PRIVATE KEY-----', 'private key'],
  ])('flags %s', (text, hint) => {
    expect(looksLikeSecret(text)).toBe(hint);
  });

  it.each([
    'Password manager: use the shared vault',
    'Reset passwords via the self-service portal',
    'Pinned tab in Teams',
    'Spinning disks in the NAS',
    'Tokens of appreciation',
    'Passport office next door',
    '',
  ])('does not flag %s', (text) => {
    expect(looksLikeSecret(text)).toBeNull();
  });

  it('reports the fields that trip the guard', () => {
    const d = { ...emptyDraft(), name: 'X', notes: 'pw=abc', systems: 'NAS pwd' };
    expect(secretWarnings(d)).toEqual([
      ['Key systems', 'password'],
      ['Notes', 'password'],
    ]);
    expect(secretWarnings(SAMPLE_CARD)).toEqual([]);
  });
});

describe('links, tel and mail', () => {
  it('allows only http(s) and adds https to bare hosts', () => {
    expect(normaliseUrl('portal.example.com')).toEqual({
      ok: true,
      url: 'https://portal.example.com/',
    });
    expect(normaliseUrl('http://example.com/x')).toEqual({ ok: true, url: 'http://example.com/x' });
    expect(normaliseUrl('javascript:alert(1)').ok).toBe(false);
    expect(normaliseUrl('ftp://example.com').ok).toBe(false);
    expect(normaliseUrl('data:text/html,hi').ok).toBe(false);
    expect(normaliseUrl('').ok).toBe(false);
    expect(normaliseUrl('http://').ok).toBe(false);
  });
  it('builds tel: links with extensions', () => {
    expect(telHref('+1 (555) 010-0100')).toBe('tel:+15550100100');
    expect(telHref('555 0100 x 23')).toBe('tel:5550100;ext=23');
    expect(telHref('555-0100 ext. 7')).toBe('tel:5550100;ext=7');
    expect(telHref('n/a')).toBeNull();
  });
  it('builds mailto: links', () => {
    expect(mailHref(' alex@example.com ')).toBe('mailto:alex@example.com');
    expect(mailHref('alex@')).toBeNull();
  });
});

describe('validate and clean', () => {
  it('requires a name and valid links and emails', () => {
    expect(validateDraft(emptyDraft()).name).toBeDefined();
    const d = {
      ...emptyDraft(),
      name: 'A',
      links: [{ name: 'x', url: 'javascript:void(0)' }],
      contacts: [{ name: 'B', email: 'nope' }],
    };
    const e = validateDraft(d);
    expect(e.links).toMatch(/http/);
    expect(e.emails).toMatch(/nope/);
    expect(validateDraft(SAMPLE_CARD)).toEqual({});
  });
  it('ignores fully empty link rows when validating', () => {
    expect(validateDraft({ ...emptyDraft(), name: 'A', links: [{ name: '', url: '' }] })).toEqual(
      {},
    );
  });
  it('trims, drops empty rows and normalises links', () => {
    const c = cleanDraft(
      {
        name: ' Example Co ',
        sites: '  ',
        systems: ' M365 ',
        notes: ' hi ',
        contacts: [
          { name: ' Alex ', role: ' ', phone: '555', email: '' },
          { name: '', role: '', phone: '', email: '' },
        ],
        links: [
          { name: '', url: 'portal.example.com' },
          { name: '', url: '' },
        ],
      },
      42,
    );
    expect(c).toEqual({
      name: 'Example Co',
      systems: 'M365',
      notes: 'hi',
      contacts: [{ name: 'Alex', phone: '555' }],
      links: [{ name: 'portal.example.com', url: 'https://portal.example.com/' }],
      updated: 42,
    });
  });
  it('round-trips through toDraft', () => {
    const card: ClientCard = { id: 1, ...cleanDraft(SAMPLE_CARD, 1) };
    expect(cleanDraft(toDraft(card), 1)).toEqual(cleanDraft(SAMPLE_CARD, 1));
  });
});

describe('searchCards', () => {
  const mk = (name: string, extra: Partial<ClientCard> = {}): ClientCard => ({
    name,
    contacts: [],
    links: [],
    notes: '',
    updated: 0,
    ...extra,
  });
  const cards = [
    mk('Zeta Dental', { systems: 'Dentrix server' }),
    mk('Acme Café', { contacts: [{ name: 'Jordan', email: 'jordan@example.com' }] }),
    mk('Dental Supply Co'),
  ];
  it('sorts by name with no query', () => {
    expect(searchCards(cards, ' ').map((c) => c.name)).toEqual([
      'Acme Café',
      'Dental Supply Co',
      'Zeta Dental',
    ]);
  });
  it('matches any field, accent-insensitive, all words', () => {
    expect(searchCards(cards, 'cafe').map((c) => c.name)).toEqual(['Acme Café']);
    expect(searchCards(cards, 'jordan example').map((c) => c.name)).toEqual(['Acme Café']);
    expect(searchCards(cards, 'dentrix').map((c) => c.name)).toEqual(['Zeta Dental']);
    expect(searchCards(cards, 'nothing')).toEqual([]);
  });
  it('puts name matches first', () => {
    const list = [mk('Alpha', { notes: 'dental referral' }), mk('Dental Supply Co')];
    expect(searchCards(list, 'dental').map((c) => c.name)).toEqual(['Dental Supply Co', 'Alpha']);
  });
});

describe('cardDoc', () => {
  it('exports a card as an ITGlue note', () => {
    const card: ClientCard = { id: 1, ...cleanDraft(SAMPLE_CARD, Date.now()) };
    const text = formatITGlueNote(cardDoc(card));
    expect(text).toContain('Client card: Example Co');
    expect(text).toContain('Sites:\n    Main office: 100 Example St');
    expect(text).toContain('Alex Example · (Office manager) · +1 555 0100 · alex@example.com');
    expect(text).toContain('Client portal: https://portal.example.com/');
    expect(text).toContain('Notes\n  Parking at the back.');
  });
  it('handles an empty card', () => {
    expect(cardDoc({ name: 'X', contacts: [], links: [], notes: '', updated: 0 }).results).toBe(
      '(empty card)',
    );
  });
});
