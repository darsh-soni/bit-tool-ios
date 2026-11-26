import { describe, expect, it } from 'vitest';
import {
  Md5,
  compareExpected,
  digest,
  formatBytes,
  guessAlgorithm,
  isAlgorithm,
  md5,
  toBase64,
  toHex,
  utf8,
} from './logic';

const hexMd5 = (s: string) => toHex(md5(utf8(s)));

describe('MD5 (RFC 1321 appendix A.5 test suite)', () => {
  const vectors: [string, string][] = [
    ['', 'd41d8cd98f00b204e9800998ecf8427e'],
    ['a', '0cc175b9c0f1b6a831c399e269772661'],
    ['abc', '900150983cd24fb0d6963f7d28e17f72'],
    ['message digest', 'f96b697d7cb7938d525a2f31aaf161d0'],
    ['abcdefghijklmnopqrstuvwxyz', 'c3fcd3d76192e4007dfb496cca67e13b'],
    [
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
      'd174ab98d277d9f5a5611c2c9f419d9f',
    ],
    [
      '12345678901234567890123456789012345678901234567890123456789012345678901234567890',
      '57edf4a22be3c955ac49da2e2107b67a',
    ],
  ];
  for (const [input, expected] of vectors) {
    it(`md5("${input.slice(0, 20)}${input.length > 20 ? '…' : ''}")`, () => {
      expect(hexMd5(input)).toBe(expected);
    });
  }

  it('handles the 55/56/64-byte padding boundaries', () => {
    expect(hexMd5('a'.repeat(55))).toBe('ef1772b6dff9a122358552954ad0df65');
    expect(hexMd5('a'.repeat(56))).toBe('3b0c8ac703f828b04c6c197006d17218');
    expect(hexMd5('a'.repeat(64))).toBe('014842d480b571495a4a0363793f7367');
  });

  it('is identical when fed in odd-sized chunks', () => {
    const data = utf8('The quick brown fox jumps over the lazy dog. '.repeat(50));
    const whole = toHex(md5(data));
    const h = new Md5();
    for (let i = 0; i < data.length; i += 37) h.update(data.subarray(i, i + 37));
    expect(toHex(h.digest())).toBe(whole);
    expect(hexMd5('The quick brown fox jumps over the lazy dog')).toBe(
      '9e107d9d372bb6826bd81d3542a419d6',
    );
  });

  it('matches a 1 MB buffer computed in 1-byte and 64 KB pieces', () => {
    const data = new Uint8Array(1024 * 1024).map((_, i) => (i * 31) & 0xff);
    const a = new Md5();
    for (let i = 0; i < data.length; i += 65536) a.update(data.subarray(i, i + 65536));
    const b = new Md5();
    for (let i = 0; i < 1000; i++) b.update(data.subarray(i, i + 1));
    b.update(data.subarray(1000));
    expect(toHex(a.digest())).toBe(toHex(b.digest()));
  });
});

describe('SHA via WebCrypto (NIST "abc" vectors)', () => {
  const abc = utf8('abc');
  it('SHA-1', async () => {
    expect(toHex(await digest('SHA-1', abc))).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
  });
  it('SHA-256', async () => {
    expect(toHex(await digest('SHA-256', abc))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
  it('SHA-384', async () => {
    expect(toHex(await digest('SHA-384', abc))).toBe(
      'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
    );
  });
  it('SHA-512', async () => {
    expect(toHex(await digest('SHA-512', abc))).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    );
  });
  it('MD5 through digest()', async () => {
    expect(toHex(await digest('MD5', abc))).toBe('900150983cd24fb0d6963f7d28e17f72');
  });
  it('empty SHA-256', async () => {
    expect(toHex(await digest('SHA-256', new Uint8Array()))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});

describe('formatting and compare', () => {
  const d = md5(utf8('abc'));
  it('hex upper/lower and base64', () => {
    expect(toHex(d, true)).toBe('900150983CD24FB0D6963F7D28E17F72');
    expect(toBase64(d)).toBe('kAFQmDzST7DWlj99KOF/cg==');
  });
  it('compareExpected ignores case, whitespace, colons; accepts base64', () => {
    expect(compareExpected('', d)).toBeNull();
    expect(compareExpected('  900150983CD24FB0 D6963F7D28E17F72\n', d)).toBe(true);
    expect(compareExpected('90:01:50:98:3c:d2:4f:b0:d6:96:3f:7d:28:e1:7f:72', d)).toBe(true);
    expect(compareExpected('kAFQmDzST7DWlj99KOF/cg==', d)).toBe(true);
    expect(compareExpected('kAFQmDzST7DWlj99KOF/cg', d)).toBe(true);
    expect(compareExpected('900150983cd24fb0d6963f7d28e17f73', d)).toBe(false);
    expect(compareExpected('nope!', d)).toBe(false);
  });
  it('guessAlgorithm by length', () => {
    expect(guessAlgorithm('d41d8cd98f00b204e9800998ecf8427e')).toBe('MD5');
    expect(guessAlgorithm('a'.repeat(64))).toBe('SHA-256');
    expect(guessAlgorithm('a'.repeat(40))).toBe('SHA-1');
    expect(guessAlgorithm('a'.repeat(10))).toBeNull();
    expect(guessAlgorithm('xyz')).toBeNull();
  });
  it('isAlgorithm and formatBytes', () => {
    expect(isAlgorithm('SHA-256')).toBe(true);
    expect(isAlgorithm('sha256')).toBe(false);
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(250 * 1024 * 1024)).toBe('250 MB');
  });
});
