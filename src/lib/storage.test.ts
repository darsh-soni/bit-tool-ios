import { beforeEach, describe, expect, it } from 'vitest';
import {
  addHistory,
  db,
  exportBackup,
  importBackup,
  listFavourites,
  listHistory,
  setFavourites,
  toggleFavourite,
  validateBackup,
} from './storage';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('favourites', () => {
  it('toggles and keeps order', async () => {
    await toggleFavourite('dns');
    await toggleFavourite('subnet');
    await toggleFavourite('mail');
    expect(await listFavourites()).toEqual(['dns', 'subnet', 'mail']);
    await toggleFavourite('subnet');
    expect(await listFavourites()).toEqual(['dns', 'mail']);
    await setFavourites(['mail', 'dns']);
    expect(await listFavourites()).toEqual(['mail', 'dns']);
  });
});

describe('history', () => {
  it('keeps the newest 20 and de-duplicates by href', async () => {
    for (let i = 0; i < 25; i++) {
      await addHistory({
        toolId: 'dns',
        title: `q${i}`,
        summary: '',
        href: `#/dns?d=${i}`,
        at: 1000 + i,
      });
    }
    await addHistory({ toolId: 'dns', title: 'again', summary: '', href: '#/dns?d=24', at: 5000 });
    const h = await listHistory();
    expect(h).toHaveLength(20);
    expect(h[0]!.title).toBe('again');
    expect(h.filter((e) => e.href === '#/dns?d=24')).toHaveLength(1);
  });
});

describe('backup', () => {
  it('round-trips', async () => {
    await setFavourites(['dns']);
    await addHistory({ toolId: 'dns', title: 't', summary: 's', href: '#/dns', at: 1 });
    const b = JSON.parse(JSON.stringify(await exportBackup('BIT Pocket 0.1.0')));
    await db.favourites.clear();
    await db.history.clear();
    await importBackup(b);
    expect(await listFavourites()).toEqual(['dns']);
    expect((await listHistory())[0]!.title).toBe('t');
  });

  it('round-trips every table and accepts version 1 files', async () => {
    await db.links.add({ name: 'Portal', url: 'https://example.com', order: 0 });
    const b = JSON.parse(JSON.stringify(await exportBackup('x')));
    expect(b.version).toBe(2);
    await db.links.clear();
    await importBackup(b);
    expect((await db.links.toArray())[0]!.name).toBe('Portal');
    await importBackup({
      format: 'bitpocket-backup',
      version: 1,
      settings: {},
      tables: { favourites: [], history: [] },
    });
    expect(await db.links.count()).toBe(1); // tables absent from a v1 file are kept
  });

  it('rejects foreign or malformed files', () => {
    expect(() => validateBackup({})).toThrow(/isn't a BIT Pocket backup/);
    expect(() => validateBackup({ format: 'bitpocket-backup', version: 3 })).toThrow(/version/);
    expect(() =>
      validateBackup({
        format: 'bitpocket-backup',
        version: 2,
        tables: { favourites: [], history: [], evil: [] },
      }),
    ).toThrow(/Unknown table/);
    expect(() =>
      validateBackup({
        format: 'bitpocket-backup',
        version: 1,
        tables: { favourites: [{}], history: [] },
      }),
    ).toThrow(/favourite/);
  });
});
