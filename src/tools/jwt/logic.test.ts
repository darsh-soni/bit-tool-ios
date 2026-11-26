import { describe, expect, it } from 'vitest';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  claimRows,
  claimValue,
  decodeJwt,
  formatUtc,
  humanDuration,
  normalizeToken,
  sampleJwt,
  timeRows,
  tokenState,
} from './logic';

// jwt.io's classic example token (HS256, public test vector).
const JWT_IO =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

const enc = (o: unknown) => bytesToBase64Url(new TextEncoder().encode(JSON.stringify(o)));

describe('normalizeToken', () => {
  it('strips Bearer, Authorization and whitespace', () => {
    expect(normalizeToken('  Bearer abc.def.ghi ')).toBe('abc.def.ghi');
    expect(normalizeToken('Authorization: Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(normalizeToken('bearer abc.\n def.ghi')).toBe('abc.def.ghi');
    expect(normalizeToken('"abc.def.ghi"')).toBe('abc.def.ghi');
  });
});

describe('base64url', () => {
  it('round-trips bytes including - and _', () => {
    const bytes = new Uint8Array([0xfb, 0xff, 0xfe, 0x00, 0x10]);
    const s = bytesToBase64Url(bytes);
    expect(s).not.toMatch(/[+/=]/);
    expect(Array.from(base64UrlToBytes(s)!)).toEqual(Array.from(bytes));
  });
  it('rejects invalid input', () => {
    expect(base64UrlToBytes('a')).toBeNull();
    expect(base64UrlToBytes('ab$c')).toBeNull();
  });
});

describe('decodeJwt', () => {
  it('decodes the jwt.io example', () => {
    const r = decodeJwt(JWT_IO);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.jwt.alg).toBe('HS256');
    expect(r.jwt.header).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(r.jwt.payload).toEqual({ sub: '1234567890', name: 'John Doe', iat: 1516239022 });
    expect(r.jwt.signature).toBe('SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c');
    expect(r.jwt.payloadJson).toContain('\n  "name": "John Doe"');
    expect(r.jwt.warnings).toEqual([]);
  });

  it('accepts a leading Bearer', () => {
    expect(decodeJwt(`Bearer ${JWT_IO}`).ok).toBe(true);
  });

  it('decodes UTF-8 claims', () => {
    const t = `${enc({ alg: 'HS256' })}.${enc({ name: 'Zoë Ŝmith 日本' })}.sig`;
    const r = decodeJwt(t);
    expect(r.ok && r.jwt.payload.name).toBe('Zoë Ŝmith 日本');
  });

  it('warns but decodes alg none', () => {
    const r = decodeJwt(`${enc({ alg: 'none' })}.${enc({ sub: 'x' })}.`);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.jwt.warnings[0]).toMatch(/unsigned/);
  });

  it('warns when alg is missing', () => {
    const r = decodeJwt(`${enc({ typ: 'JWT' })}.${enc({ sub: 'x' })}.`);
    expect(r.ok && r.jwt.warnings[0]).toMatch(/no alg/);
  });

  it('explains errors', () => {
    expect(decodeJwt('')).toEqual({ ok: false, error: 'Paste a token.' });
    const two = decodeJwt('abc.def');
    expect(!two.ok && two.error).toMatch(/three parts/);
    const jwe = decodeJwt('a.b.c.d.e');
    expect(!jwe.ok && jwe.error).toMatch(/JWE/);
    const bad = decodeJwt(`${enc({ alg: 'HS256' })}.!!!.x`);
    expect(!bad.ok && bad.error).toMatch(/payload isn't valid Base64url/);
    const notJson = decodeJwt(`${bytesToBase64Url(new TextEncoder().encode('hi'))}.e30.x`);
    expect(!notJson.ok && notJson.error).toMatch(/header isn't valid JSON/);
    const arr = decodeJwt(`${enc([1])}.e30.x`);
    expect(!arr.ok && arr.error).toMatch(/not a JSON object|isn't a JSON object/);
    const badUtf8 = decodeJwt(`${bytesToBase64Url(new Uint8Array([0xff, 0xfe]))}.e30.x`);
    expect(!badUtf8.ok && badUtf8.error).toMatch(/UTF-8/);
  });
});

describe('claims', () => {
  it('explains known claims and formats values', () => {
    const rows = claimRows({ tid: 'abc', roles: ['A', 'B'], custom: { x: 1 } });
    expect(rows[0]).toMatchObject({ key: 'tid', value: 'abc' });
    expect(rows[0]!.meaning).toMatch(/Tenant/);
    expect(rows[1]!.value).toBe('A, B');
    expect(rows[2]).toEqual({ key: 'custom', value: '{"x":1}', meaning: undefined });
    expect(claimValue(42)).toBe('42');
  });
});

describe('time', () => {
  const now = Date.UTC(2026, 10, 26, 12, 0, 0);
  const s = now / 1000;

  it('humanDuration', () => {
    expect(humanDuration(40_000)).toBe('40 s');
    expect(humanDuration(52 * 60_000)).toBe('52 min');
    expect(humanDuration(3 * 3600_000)).toBe('3 h');
    expect(humanDuration(3 * 3600_000 + 5 * 60_000)).toBe('3 h 5 min');
    expect(humanDuration(30 * 3600_000)).toBe('30 h');
    expect(humanDuration(52 * 3600_000)).toBe('2 d 4 h');
  });

  it('tokenState', () => {
    expect(tokenState({ exp: s - 3 * 3600 }, now)).toEqual({
      kind: 'expired',
      label: 'Expired 3 h ago',
    });
    expect(tokenState({ exp: s + 52 * 60 }, now)).toEqual({
      kind: 'valid',
      label: 'Valid for 52 min',
    });
    expect(tokenState({ nbf: s + 120, exp: s + 3600 }, now).kind).toBe('not-yet');
    expect(tokenState({}, now).kind).toBe('no-exp');
    expect(tokenState({ exp: 'soon' }, now).kind).toBe('no-exp');
  });

  it('timeRows in UTC and relative', () => {
    const rows = timeRows({ iat: s - 600, exp: s + 3600, foo: 1 }, now);
    expect(rows.map((r) => r.key)).toEqual(['exp', 'iat']);
    expect(rows[0]!.utc).toBe('2026-11-26 13:00:00 UTC');
    expect(rows[0]!.relative).toBe('in 1 h');
    expect(rows[1]!.relative).toBe('10 min ago');
    expect(rows[0]!.local).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \(UTC[+-]\d\d:\d\d\)$/);
    expect(formatUtc(new Date(0))).toBe('1970-01-01 00:00:00 UTC');
  });
});

describe('sampleJwt', () => {
  it('decodes and is valid for about an hour', () => {
    const now = Date.UTC(2026, 0, 1);
    const r = decodeJwt(sampleJwt(now));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.jwt.payload.upn).toBe('alex@example.com');
    expect(tokenState(r.jwt.payload, now)).toEqual({ kind: 'valid', label: 'Valid for 52 min' });
  });
});
