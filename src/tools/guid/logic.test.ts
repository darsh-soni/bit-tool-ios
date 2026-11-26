import { describe, expect, it } from 'vitest';
import {
  FORMATS,
  clampCount,
  formatGuid,
  newUuid,
  uuidV4FromBytes,
  validateGuid,
  type GuidInfo,
} from './logic';

const info = (s: string): GuidInfo => {
  const r = validateGuid(s);
  if (!r.ok) throw new Error(r.error);
  return r.info;
};

describe('generation', () => {
  it('newUuid gives valid, unique v4 RFC UUIDs', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const u = newUuid();
      const i2 = info(u);
      expect(i2.version).toBe(4);
      expect(i2.variant).toBe('RFC 9562 / 4122');
      expect(u).toBe(i2.canonical);
      seen.add(u);
    }
    expect(seen.size).toBe(500);
  });

  it('fallback v4 builder sets version and variant bits', () => {
    expect(uuidV4FromBytes(new Uint8Array(16))).toBe('00000000-0000-4000-8000-000000000000');
    expect(uuidV4FromBytes(new Uint8Array(16).fill(0xff))).toBe(
      'ffffffff-ffff-4fff-bfff-ffffffffffff',
    );
    for (let i = 0; i < 100; i++) {
      const v = info(uuidV4FromBytes(crypto.getRandomValues(new Uint8Array(16))));
      expect(v.version).toBe(4);
      expect(v.variant).toBe('RFC 9562 / 4122');
    }
    expect(() => uuidV4FromBytes(new Uint8Array(15))).toThrow();
  });

  it('works when crypto.randomUUID is missing', () => {
    const orig = crypto.randomUUID;
    try {
      Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
      expect(info(newUuid()).version).toBe(4);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: orig, configurable: true });
    }
  });

  it('clamps count', () => {
    expect(clampCount(0)).toBe(1);
    expect(clampCount(500)).toBe(100);
    expect(clampCount(NaN)).toBe(1);
  });
});

describe('formats', () => {
  const g = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
  it('formats every way and each validates back to the same GUID', () => {
    for (const f of FORMATS) {
      const out = formatGuid(g, f.value);
      expect(out).toBe(f.example);
      expect(info(out).canonical).toBe(g);
    }
  });
});

describe('validateGuid', () => {
  it('accepts common spellings and reports the input format', () => {
    expect(info('  3F2504E0-4F89-41D3-9A0C-0305E82C3301 ').inputFormat).toBe('plain');
    expect(info('{3f2504e0-4f89-41d3-9a0c-0305e82c3301}').inputFormat).toBe('braced');
    expect(info('(3f2504e0-4f89-41d3-9a0c-0305e82c3301)').inputFormat).toBe('parenthesised');
    expect(info('URN:UUID:3f2504e0-4f89-41d3-9a0c-0305e82c3301').inputFormat).toBe('URN');
    expect(info('3f2504e04f8941d39a0c0305e82c3301').inputFormat).toBe('no dashes');
  });

  it('reads versions 1–8', () => {
    for (let v = 1; v <= 8; v++) {
      const i = info(`12345678-1234-${v}234-8234-123456789abc`);
      expect(i.version).toBe(v);
      expect(i.versionName).toMatch(new RegExp(`^v${v}`));
    }
    expect(info('12345678-1234-9234-a234-123456789abc').versionName).toMatch(/not defined/);
  });

  it('reads every variant', () => {
    expect(info('12345678-1234-4234-0234-123456789abc').variant).toMatch(/NCS/);
    expect(info('12345678-1234-4234-7234-123456789abc').variant).toMatch(/NCS/);
    expect(info('12345678-1234-4234-8234-123456789abc').variant).toMatch(/RFC/);
    expect(info('12345678-1234-4234-b234-123456789abc').variant).toMatch(/RFC/);
    expect(info('12345678-1234-4234-c234-123456789abc').variant).toMatch(/Microsoft/);
    expect(info('12345678-1234-4234-d234-123456789abc').variant).toMatch(/Microsoft/);
    expect(info('12345678-1234-4234-e234-123456789abc').variant).toMatch(/Reserved/);
    expect(info('12345678-1234-4234-f234-123456789abc').variant).toMatch(/Reserved/);
    expect(info('12345678-1234-4234-c234-123456789abc').versionName).toMatch(/only apply/);
  });

  it('nil and max', () => {
    expect(info('00000000-0000-0000-0000-000000000000').special).toBe('nil');
    expect(info('FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF').special).toBe('max');
  });

  it('extracts timestamps (RFC 9562 test vectors)', () => {
    // RFC 9562 Appendix A: v1 C232AB00-9414-11EC-B3C8-9F6BDECED846 = 2022-02-22 19:22:22 UTC
    expect(info('C232AB00-9414-11EC-B3C8-9F6BDECED846').time?.toISOString()).toBe(
      '2022-02-22T19:22:22.000Z',
    );
    // v6 1EC9414C-232A-6B00-B3C8-9F6BDECED846, same instant
    expect(info('1EC9414C-232A-6B00-B3C8-9F6BDECED846').time?.toISOString()).toBe(
      '2022-02-22T19:22:22.000Z',
    );
    // v7 017F22E2-79B0-7CC3-98C4-DC0C0C07398F = 2022-02-22 19:22:22 UTC
    expect(info('017F22E2-79B0-7CC3-98C4-DC0C0C07398F').time?.toISOString()).toBe(
      '2022-02-22T19:22:22.000Z',
    );
    expect(info('3f2504e0-4f89-41d3-9a0c-0305e82c3301').time).toBeUndefined();
  });

  it('explains what is wrong', () => {
    const err = (s: string) => {
      const r = validateGuid(s);
      expect(r.ok).toBe(false);
      return r.ok ? '' : r.error;
    };
    expect(err('')).toMatch(/Empty/);
    expect(err('3f2504e0-4f89-41d3-9a0c-0305e82c330')).toMatch(/31 hex digits/);
    expect(err('3f2504e0-4f89-41d3-9a0c-0305e82c33zz')).toMatch(/Not hex: “z”/);
    expect(err('3f2504e04f89-41d3-9a0c-0305-e82c3301')).toMatch(/wrong place/);
    expect(err('{3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toMatch(/Not hex/);
  });
});
