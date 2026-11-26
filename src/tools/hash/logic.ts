/**
 * Hashing helpers. SHA family via WebCrypto (crypto.subtle.digest); MD5 in pure TypeScript
 * (RFC 1321) because WebCrypto doesn't offer it and vendors still publish MD5 checksums.
 */

export const ALGORITHMS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
export type Algorithm = (typeof ALGORITHMS)[number];

export const isAlgorithm = (s: string): s is Algorithm =>
  (ALGORITHMS as readonly string[]).includes(s);

/** Digest length in bytes. */
export const DIGEST_BYTES: Record<Algorithm, number> = {
  MD5: 16,
  'SHA-1': 20,
  'SHA-256': 32,
  'SHA-384': 48,
  'SHA-512': 64,
};

// ---------- MD5 (RFC 1321) ----------

const S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
  20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6,
  10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
const K = Array.from(
  { length: 64 },
  (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0,
);

/** Incremental MD5: feed chunks with update(), then digest(). */
export class Md5 {
  private a = 0x67452301;
  private b = 0xefcdab89;
  private c = 0x98badcfe;
  private d = 0x10325476;
  private buf = new Uint8Array(64);
  private bufLen = 0;
  private total = 0;
  private x = new Uint32Array(16);

  update(data: Uint8Array): this {
    this.total += data.length;
    let i = 0;
    if (this.bufLen > 0) {
      const take = Math.min(64 - this.bufLen, data.length);
      this.buf.set(data.subarray(0, take), this.bufLen);
      this.bufLen += take;
      i = take;
      if (this.bufLen === 64) {
        this.block(this.buf, 0);
        this.bufLen = 0;
      }
    }
    for (; i + 64 <= data.length; i += 64) this.block(data, i);
    if (i < data.length) {
      this.buf.set(data.subarray(i), 0);
      this.bufLen = data.length - i;
    }
    return this;
  }

  digest(): Uint8Array {
    const bits = this.total * 8;
    const padLen = this.bufLen < 56 ? 56 - this.bufLen : 120 - this.bufLen;
    const pad = new Uint8Array(padLen + 8);
    pad[0] = 0x80;
    // 64-bit little-endian length in bits.
    const lo = bits >>> 0;
    const hi = Math.floor(bits / 2 ** 32) >>> 0;
    for (let j = 0; j < 4; j++) {
      pad[padLen + j] = (lo >>> (8 * j)) & 0xff;
      pad[padLen + 4 + j] = (hi >>> (8 * j)) & 0xff;
    }
    const total = this.total;
    this.update(pad);
    this.total = total;
    const out = new Uint8Array(16);
    [this.a, this.b, this.c, this.d].forEach((w, k) => {
      for (let j = 0; j < 4; j++) out[k * 4 + j] = (w >>> (8 * j)) & 0xff;
    });
    return out;
  }

  private block(m: Uint8Array, off: number) {
    const x = this.x;
    for (let j = 0; j < 16; j++) {
      const o = off + j * 4;
      x[j] = (m[o]! | (m[o + 1]! << 8) | (m[o + 2]! << 16) | (m[o + 3]! << 24)) >>> 0;
    }
    let a = this.a;
    let b = this.b;
    let c = this.c;
    let d = this.d;
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const tmp = d;
      d = c;
      c = b;
      const sum = (a + f + K[i]! + x[g]!) >>> 0;
      const s = S[i]!;
      b = (b + ((sum << s) | (sum >>> (32 - s)))) >>> 0;
      a = tmp;
    }
    this.a = (this.a + a) >>> 0;
    this.b = (this.b + b) >>> 0;
    this.c = (this.c + c) >>> 0;
    this.d = (this.d + d) >>> 0;
  }
}

export const md5 = (data: Uint8Array): Uint8Array => new Md5().update(data).digest();

// ---------- Digest ----------

/** Hash bytes with any supported algorithm. SHA uses WebCrypto (needs a secure context). */
export async function digest(alg: Algorithm, data: Uint8Array): Promise<Uint8Array> {
  if (alg === 'MD5') return md5(data);
  if (!globalThis.crypto?.subtle)
    throw new Error('WebCrypto is not available here (it needs HTTPS).');
  return new Uint8Array(await crypto.subtle.digest(alg, data as Uint8Array<ArrayBuffer>));
}

export const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s);

export function toHex(bytes: Uint8Array, upper = false): string {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return upper ? s.toUpperCase() : s;
}

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/**
 * Compare a pasted "expected" checksum with a digest. Hex ignores case, whitespace, colons
 * and dashes; Base64 is accepted as well. Returns null when expected is empty.
 */
export function compareExpected(expected: string, digestBytes: Uint8Array): boolean | null {
  const raw = expected.replace(/\s+/g, '');
  if (!raw) return null;
  const hex = raw.replace(/[:-]/g, '').toLowerCase();
  if (/^[0-9a-f]+$/.test(hex)) return hex === toHex(digestBytes);
  return raw.replace(/=+$/, '') === toBase64(digestBytes).replace(/=+$/, '');
}

/** Guess the algorithm from the length of a hex checksum (32 → MD5, 64 → SHA-256…). */
export function guessAlgorithm(expected: string): Algorithm | null {
  const hex = expected.replace(/[\s:-]+/g, '');
  if (!/^[0-9a-fA-F]+$/.test(hex)) return null;
  const n = hex.length / 2;
  return ALGORITHMS.find((a) => DIGEST_BYTES[a] === n) ?? null;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

/** Files above this size get a memory warning on iOS (SubtleCrypto can't stream). */
export const LARGE_FILE_BYTES = 200 * 1024 * 1024;
/** Chunk size for incremental MD5 over files. */
export const CHUNK_BYTES = 4 * 1024 * 1024;
