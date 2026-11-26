import { describe, expect, it } from 'vitest';
import {
  detect,
  formatIPv6,
  maskToPrefix,
  normaliseDomain,
  normaliseEmail,
  normaliseGuid,
  normaliseMac,
  parseIPv4,
  parseIPv6,
  type InputKind,
} from './detect';

const kinds = (s: string): InputKind[] => detect(s).map((d) => d.kind);
const first = (s: string) => detect(s)[0];

// Synthetic JWT: header {"alg":"HS256","typ":"JWT"}, payload {"sub":"123","name":"Test"}.
const b64url = (o: unknown) =>
  btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const JWT = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: '123', name: 'Test' })}.c2lnbmF0dXJl`;

describe('parseIPv4', () => {
  it.each([
    ['0.0.0.0', [0, 0, 0, 0]],
    ['255.255.255.255', [255, 255, 255, 255]],
    ['192.0.2.1', [192, 0, 2, 1]],
  ])('parses %s', (s, v) => expect(parseIPv4(s)).toEqual(v));

  it.each([
    '256.1.1.1',
    '1.2.3',
    '1.2.3.4.5',
    '01.2.3.4',
    '1.2.3.-4',
    'a.b.c.d',
    '',
    '1..2.3',
    ' 1.2.3.4',
  ])('rejects %j', (s) => expect(parseIPv4(s)).toBeNull());
});

describe('maskToPrefix', () => {
  it.each([
    ['255.255.255.0', 24],
    ['255.255.255.255', 32],
    ['0.0.0.0', 0],
    ['255.255.254.0', 23],
    ['255.255.255.252', 30],
    ['128.0.0.0', 1],
  ])('%s -> /%i', (m, p) => expect(maskToPrefix(m)).toBe(p));

  it.each(['255.0.255.0', '255.255.255.1', '0.255.255.255', 'x'])(
    'rejects non-contiguous %s',
    (m) => expect(maskToPrefix(m)).toBeNull(),
  );
});

describe('parseIPv6 / formatIPv6', () => {
  it.each([
    ['::', '::'],
    ['::1', '::1'],
    ['2001:db8::1', '2001:db8::1'],
    ['2001:0DB8:0000:0000:0000:0000:0000:0001', '2001:db8::1'],
    ['fe80::1%en0', 'fe80::1'],
    ['[2001:db8::1]', '2001:db8::1'],
    ['::ffff:192.0.2.1', '::ffff:c000:201'],
    ['2001:db8:0:0:1:0:0:1', '2001:db8::1:0:0:1'],
    ['2001:db8:0:1:1:1:1:1', '2001:db8:0:1:1:1:1:1'],
    ['1:2:3:4:5:6:7::', '1:2:3:4:5:6:7:0'],
  ])('%s -> %s', (input, canonical) => {
    const g = parseIPv6(input);
    expect(g).not.toBeNull();
    expect(formatIPv6(g!)).toBe(canonical);
  });

  it.each([
    '1:2:3:4:5:6:7:8:9',
    '1::2::3',
    '12345::',
    'g::1',
    '1:2:3:4:5:6:7',
    '1.2.3.4',
    'fe80::1%',
    '::1.2.3.256',
    '1:2:3:4:5:6:7:8::',
  ])('rejects %s', (s) => expect(parseIPv6(s)).toBeNull());
});

describe('normaliseDomain', () => {
  it.each([
    ['bercell.com', 'bercell.com'],
    ['Bercell.COM.', 'bercell.com'],
    ['mail.sub.example.co.uk', 'mail.sub.example.co.uk'],
    ['_dmarc.example.com', '_dmarc.example.com'],
    ['xn--bcher-kva.example', 'xn--bcher-kva.example'],
    ['bücher.example', 'xn--bcher-kva.example'],
  ])('%s -> %s', (s, v) => expect(normaliseDomain(s)).toBe(v));

  it.each([
    'localhost',
    'example',
    '-bad.com',
    'bad-.com',
    'a..com',
    'exa mple.com',
    'report.pdf',
    'script.ps1',
    'example.c',
    'example.123',
    `${'a'.repeat(64)}.com`,
  ])('rejects %s', (s) => expect(normaliseDomain(s)).toBeNull());

  it('accepts a long but legal name and rejects > 253 chars', () => {
    const label = 'a'.repeat(63);
    expect(normaliseDomain(`${label}.${label}.${label}.com`)).not.toBeNull();
    expect(normaliseDomain(`${label}.${label}.${label}.${label}.com`)).toBeNull();
  });
});

describe('normaliseEmail', () => {
  it.each([
    ['user@example.com', 'user@example.com'],
    ['First.Last+tag@Example.COM', 'First.Last+tag@example.com'],
    ['mailto:help@example.org', 'help@example.org'],
    ['Jane Doe <jane@example.net>', 'jane@example.net'],
  ])('%s -> %s', (s, v) => expect(normaliseEmail(s)).toBe(v));

  it.each([
    '@example.com',
    'user@',
    'user@localhost',
    'us er@example.com',
    '.user@example.com',
    'a..b@example.com',
  ])('rejects %s', (s) => expect(normaliseEmail(s)).toBeNull());
});

describe('normaliseMac', () => {
  it.each([
    ['AA:BB:CC:DD:EE:FF', 'aa:bb:cc:dd:ee:ff'],
    ['aa-bb-cc-dd-ee-ff', 'aa:bb:cc:dd:ee:ff'],
    ['aabb.ccdd.eeff', 'aa:bb:cc:dd:ee:ff'],
    ['AABBCCDDEEFF', 'aa:bb:cc:dd:ee:ff'],
  ])('%s -> %s', (s, v) => expect(normaliseMac(s)).toBe(v));

  it.each([
    'aa:bb:cc:dd:ee',
    'aa:bb-cc:dd:ee:ff',
    'gg:bb:cc:dd:ee:ff',
    'aabbccddeef',
    'aabb.ccdd.eef',
  ])('rejects %s', (s) => expect(normaliseMac(s)).toBeNull());
});

describe('normaliseGuid', () => {
  it('accepts plain, braced, upper and urn forms', () => {
    const g = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
    expect(normaliseGuid(g)).toBe(g);
    expect(normaliseGuid(`{${g.toUpperCase()}}`)).toBe(g);
    expect(normaliseGuid(`urn:uuid:${g}`)).toBe(g);
  });
  it('rejects malformed', () => {
    expect(normaliseGuid('3f2504e0-4f89-11d3-9a0c-0305e82c330')).toBeNull();
    expect(normaliseGuid('3f2504e04f8911d39a0c0305e82c3301')).toBeNull();
  });
});

describe('detect', () => {
  it('returns nothing for empty or unrecognised input', () => {
    expect(detect('')).toEqual([]);
    expect(detect('   \n ')).toEqual([]);
    expect(detect('hello')).toEqual([]);
    expect(detect('just some words here')).toEqual([]);
    expect(detect('password')).toEqual([]);
  });

  it('domain', () => {
    expect(first('bercell.com')).toEqual({ kind: 'domain', value: 'bercell.com' });
    expect(first('  "Example.ORG"  ')).toEqual({ kind: 'domain', value: 'example.org' });
  });

  it('domain from URL', () => {
    expect(first('https://www.example.com/path?q=1')).toMatchObject({
      kind: 'domain',
      value: 'www.example.com',
    });
    expect(first('www.example.com/login')).toMatchObject({
      kind: 'domain',
      value: 'www.example.com',
    });
    expect(first('http://192.0.2.10:8080/')).toMatchObject({ kind: 'ipv4', value: '192.0.2.10' });
    expect(first('https://[2001:db8::1]/')).toMatchObject({ kind: 'ipv6', value: '2001:db8::1' });
  });

  it('email', () => {
    expect(kinds('user@example.com')).toEqual(['email']);
    expect(first('<user@example.com>')).toMatchObject({ kind: 'email', value: 'user@example.com' });
    expect(first('Jane Doe <jane@example.net>')).toMatchObject({ kind: 'email' });
  });

  it('IPv4', () => {
    expect(kinds('192.0.2.1')).toEqual(['ipv4']);
    expect(kinds('999.1.1.1')).toEqual([]);
  });

  it('IPv6', () => {
    expect(first('2001:DB8::0001')).toEqual({ kind: 'ipv6', value: '2001:db8::1' });
    expect(kinds('fe80::1%en0')).toEqual(['ipv6']);
  });

  it('CIDR', () => {
    expect(first('10.0.0.0/8')).toEqual({ kind: 'cidr', value: '10.0.0.0/8' });
    expect(first('192.168.1.10 255.255.255.0')).toMatchObject({
      kind: 'cidr',
      value: '192.168.1.10/24',
    });
    expect(first('192.168.1.10/255.255.254.0')).toMatchObject({
      kind: 'cidr',
      value: '192.168.1.10/23',
    });
    expect(first('2001:db8::/32')).toEqual({ kind: 'cidr', value: '2001:db8::/32' });
    expect(kinds('10.0.0.0/33')).not.toContain('cidr');
    expect(kinds('10.0.0.0/8')).toEqual(['cidr']);
    expect(kinds('2001:db8::/32')).toEqual(['cidr']);
    expect(kinds('192.168.1.10 255.0.255.0')).toEqual([]);
  });

  it('MAC in every format', () => {
    for (const m of ['aa:bb:cc:dd:ee:ff', 'AA-BB-CC-DD-EE-FF', 'aabb.ccdd.eeff', 'aabbccddeeff']) {
      expect(first(m)).toEqual({ kind: 'mac', value: 'aa:bb:cc:dd:ee:ff' });
    }
    expect(kinds('aabbccddeeff')).toEqual(['mac']);
  });

  it('JWT, with or without Bearer', () => {
    expect(first(JWT)).toMatchObject({ kind: 'jwt', value: JWT, hint: 'alg HS256' });
    expect(first(`Bearer ${JWT}`)).toMatchObject({ kind: 'jwt', value: JWT });
    expect(kinds('a.b.c')).not.toContain('jwt');
  });

  it('GUID', () => {
    expect(first('{3F2504E0-4F89-11D3-9A0C-0305E82C3301}')).toEqual({
      kind: 'guid',
      value: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
    });
  });

  it('Base64 text and binary', () => {
    expect(first('SGVsbG8gd29ybGQ=')).toMatchObject({ kind: 'base64', hint: '“Hello world”' });
    expect(first('SGVsbG8g\nd29ybGQ=')).toMatchObject({
      kind: 'base64',
      value: 'SGVsbG8gd29ybGQ=',
    });
    expect(first('MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA')).toMatchObject({ kind: 'base64' });
    // Plain words that happen to be valid Base64 are not claimed.
    expect(kinds('Abcd1234')).toEqual([]);
    expect(kinds('Administrator')).toEqual([]);
  });

  it('URL-encoded', () => {
    expect(first('hello%20world%21')).toMatchObject({ kind: 'urlencoded', hint: 'hello world!' });
    expect(first('a+b%3Dc')).toMatchObject({ kind: 'urlencoded', hint: 'a b=c' });
    expect(kinds('100%')).toEqual([]);
    expect(kinds('%E0%A4%A')).toEqual([]);
  });

  it('offers both URL-encoded and domain for an encoded link', () => {
    const k = kinds('https://example.com/?url=https%3A%2F%2Fother.example%2F');
    expect(k).toContain('urlencoded');
    expect(k).toContain('domain');
  });

  it('Unix time in seconds and milliseconds', () => {
    expect(first('1700000000')).toMatchObject({
      kind: 'unixtime',
      hint: '2023-11-14T22:13:20.000Z (seconds)',
    });
    expect(first('1700000000000')).toMatchObject({
      kind: 'unixtime',
      hint: '2023-11-14T22:13:20.000Z (milliseconds)',
    });
    expect(kinds('123456789')).toEqual([]); // 1973: outside the plausible range
    expect(kinds('99999999999999')).toEqual([]);
  });

  it('email headers', () => {
    const headers = [
      'Received: from mail.example.com (192.0.2.1) by mx.example.net',
      'Authentication-Results: spf=pass smtp.mailfrom=example.com',
      'From: Sender <sender@example.com>',
      'To: someone@example.net',
      'Subject: Test',
      'Message-ID: <abc@example.com>',
    ].join('\r\n');
    expect(detect(headers)).toEqual([{ kind: 'headers', value: headers, hint: '6 header lines' }]);
    expect(kinds('From: a@example.com\nTo: b@example.com\nSubject: hi')).toEqual([]);
  });

  it('strips zero-width spaces and wrapping quotes', () => {
    expect(first('\u200Bexample.com\u200B')).toMatchObject({ kind: 'domain' });
    expect(first('`192.0.2.5`')).toMatchObject({ kind: 'ipv4' });
  });

  it('never reports a kind twice', () => {
    for (const s of ['example.com', '10.0.0.1', JWT, 'SGVsbG8gd29ybGQ=']) {
      const k = kinds(s);
      expect(new Set(k).size).toBe(k.length);
    }
  });
});
