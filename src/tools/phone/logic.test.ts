import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../lib/storage';
import {
  digitsOf,
  filterContacts,
  matchesContact,
  normaliseTel,
  telHref,
  telIssue,
  telWarning,
  validateContact,
  type ContactDraft,
} from './logic';
import { addContact, deleteContact, listContacts, updateContact } from './store';

describe('normaliseTel', () => {
  it.each([
    ['+1 (613) 555-0100', '+16135550100'],
    ['613.555.0100', '6135550100'],
    ['  +44 20 7946 0000 ', '+442079460000'],
    ['613-555-0100,,123', '6135550100,,123'],
    ['613-555-0100;456', '6135550100;456'],
    ['613-555-0100 ext 12', '6135550100,12'],
    ['613-555-0100 ext. 12', '6135550100,12'],
    ['613-555-0100 Extension 7', '6135550100,7'],
    ['613-555-0100 x204', '6135550100,204'],
    ['613-555-0100x204', '6135550100,204'],
    ['1-800-FLOWERS', '18003569377'],
    ['1-800-flowers', '18003569377'],
    ['00 33 1 23 45 67 89', '0033123456789'],
    ['911', '911'],
    ['1+613', '1613'], // + only counts at the start
    ['Main 613 555 0100', '6135550100'], // a leading label isn't a vanity number
    ['Cell: +1 613 555 0100', '+16135550100'],
  ])('%s -> %s', (input, out) => {
    expect(normaliseTel(input)).toBe(out);
  });

  it.each(['', '   ', 'n/a', 'none', '---', ',;,', '*67 613 555 0100', '613 555 0100 # 22'])(
    'returns null for %j',
    (input) => {
      expect(normaliseTel(input)).toBeNull();
    },
  );

  it('explains why a number has no call link', () => {
    expect(telIssue('')).toBe('empty');
    expect(telIssue('n/a')).toBe('no-digits');
    expect(telIssue('*67 555 0100')).toBe('star-hash');
    expect(telIssue('555 0100')).toBeNull();
    expect(telWarning('555 0100 #2')).toMatch(/\* or #/);
    expect(telWarning('555 0100')).toBeNull();
  });

  it('strips leading pauses but keeps them later', () => {
    expect(normaliseTel(',,5550100')).toBe('5550100');
  });

  it('builds tel: hrefs', () => {
    expect(telHref('+1 613 555 0100 ext 12')).toBe('tel:+16135550100,12');
    expect(telHref('none')).toBeNull();
  });
});

const people: (ContactDraft & { id: number })[] = [
  { id: 1, name: 'Zoe Tremblay', org: 'Example Co', phone: '+1 613 555 0101', notes: 'Site lead' },
  { id: 2, name: 'adam Roy', org: 'Sample Ltd', phone: '705-555-0142' },
  { id: 3, name: 'Help Desk', phone: '1-800-555-0199', notes: 'After hours: press 2' },
];

describe('search', () => {
  it('matches name, org, notes, case-insensitive, all words', () => {
    expect(matchesContact(people[0]!, 'zoe')).toBe(true);
    expect(matchesContact(people[0]!, 'example lead')).toBe(true);
    expect(matchesContact(people[0]!, 'example sample')).toBe(false);
    expect(matchesContact(people[2]!, 'after hours')).toBe(true);
  });

  it('matches digits regardless of formatting', () => {
    expect(matchesContact(people[1]!, '7055550142')).toBe(true);
    expect(matchesContact(people[1]!, '(705) 555')).toBe(true);
    expect(matchesContact(people[0]!, '613555')).toBe(true);
    expect(matchesContact(people[0]!, '12')).toBe(false); // too short for a digit search
  });

  it('filters and sorts by name', () => {
    expect(filterContacts(people, '').map((c) => c.id)).toEqual([2, 3, 1]);
    expect(filterContacts(people, '555-01').map((c) => c.id)).toEqual([2, 3, 1]);
    expect(filterContacts(people, 'desk').map((c) => c.id)).toEqual([3]);
    expect(filterContacts(people, 'nobody')).toEqual([]);
  });

  it('digitsOf', () => {
    expect(digitsOf('+1 (613) 555-0100')).toBe('16135550100');
  });
});

describe('validateContact', () => {
  it('needs a name and a dialable number', () => {
    expect(validateContact({ name: '', phone: '' })).toEqual({
      name: 'Enter a name.',
      phone: 'Enter a phone number.',
    });
    expect(validateContact({ name: 'A', phone: 'n/a' }).phone).toMatch(/no digits/);
    expect(validateContact({ name: 'A', phone: '555-0100' })).toEqual({});
  });
});

describe('store', () => {
  beforeEach(async () => {
    await db.contacts.clear();
  });

  it('ships empty, then adds, updates and deletes', async () => {
    expect(await listContacts()).toEqual([]);
    const id = await addContact({ name: ' Sam ', org: ' ', phone: ' 555-0100 ', notes: '' });
    expect((await listContacts())[0]).toMatchObject({
      id,
      name: 'Sam',
      org: undefined,
      phone: '555-0100',
      notes: undefined,
    });
    await updateContact(id, { name: 'Sam R', phone: '555-0101', notes: 'Back door' });
    expect((await listContacts())[0]).toMatchObject({ name: 'Sam R', notes: 'Back door' });
    await deleteContact(id);
    expect(await listContacts()).toEqual([]);
  });
});
