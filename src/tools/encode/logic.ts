/** Encoders: Base64(url), URL, HTML entities, hex, JWT parts. Pure functions, no DOM. */
import { detect } from '../../lib/detect';

export type Mode = 'base64' | 'url' | 'html' | 'hex' | 'jwt';
export type Direction = 'encode' | 'decode';

export type Result = { ok: true; text: string } | { ok: false; error: string };

const ok = (text: string): Result => ({ ok: true, text });
const fail = (error: string): Result => ({ ok: false, error });

// ---------- UTF-8 ----------

export function utf8Bytes(text: string): Result & { bytes?: Uint8Array } {
  // TextEncoder silently replaces lone surrogates; flag them instead.
  if (/[\uD800-\uDFFF]/u.test(text))
    return fail('The text contains a broken character (lone surrogate).');
  return { ok: true, text, bytes: new TextEncoder().encode(text) };
}

export function utf8Decode(bytes: Uint8Array): Result {
  try {
    return ok(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch {
    return fail(
      `The decoded bytes aren't valid UTF-8 text (binary data?). Hex: ${bytesToHex(bytes.slice(0, 32), ' ')}${bytes.length > 32 ? ' …' : ''}`,
    );
  }
}

// ---------- Base64 ----------

export function bytesToBase64(bytes: Uint8Array, url = false): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const b = btoa(bin);
  return url ? b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b;
}

/** Decode standard or URL-safe Base64 (either alphabet, padding optional, whitespace ignored). */
export function base64ToBytes(input: string): Uint8Array | null {
  const s = input.replace(/\s+/g, '');
  if (/[+/]/.test(s) && /[-_]/.test(s)) return null; // mixed alphabets
  let b = s.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b)) return null;
  const body = b.replace(/=+$/, '');
  const pad = b.length - body.length;
  if (body.length % 4 === 1) return null;
  if (pad && (body.length + pad) % 4 !== 0) return null;
  b = body + '='.repeat((4 - (body.length % 4)) % 4);
  try {
    const bin = atob(b);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function base64Encode(text: string, url = false): Result {
  const r = utf8Bytes(text);
  return r.ok ? ok(bytesToBase64(r.bytes!, url)) : r;
}

export function base64Decode(text: string): Result {
  const bytes = base64ToBytes(text);
  if (!bytes)
    return fail(
      "That isn't valid Base64. Allowed: A–Z a–z 0–9 + / (or - _ for Base64url) and = padding at the end.",
    );
  return utf8Decode(bytes);
}

// ---------- URL ----------

export function urlEncode(text: string, full = false): Result {
  try {
    return ok(full ? encodeURI(text) : encodeURIComponent(text));
  } catch {
    return fail('The text contains a broken character (lone surrogate).');
  }
}

/** Component mode also turns "+" into a space (form encoding); our encoder writes "+" as %2B. */
export function urlDecode(text: string, full = false): Result {
  try {
    return ok(full ? decodeURI(text) : decodeURIComponent(text.replace(/\+/g, ' ')));
  } catch {
    return fail('Malformed percent-encoding: every % must be followed by valid UTF-8 hex bytes.');
  }
}

// ---------- HTML entities ----------

export const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  copy: '©',
  reg: '®',
  trade: '™',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  bull: '•',
  middot: '·',
  deg: '°',
  plusmn: '±',
  times: '×',
  divide: '÷',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  sect: '§',
  para: '¶',
  shy: '­',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  ccedil: 'ç',
};

export function htmlEncode(text: string): Result {
  return ok(
    text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;'),
  );
}

/** Decode named (common set) and numeric entities. Unknown names are left as written. */
export function htmlDecode(text: string): Result {
  return ok(
    text.replace(/&(#[0-9]+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);/g, (m, body: string) => {
      if (body[0] === '#') {
        const cp =
          body[1] === 'x' || body[1] === 'X'
            ? parseInt(body.slice(2), 16)
            : parseInt(body.slice(1), 10);
        if (!Number.isFinite(cp) || cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff))
          return '�';
        return String.fromCodePoint(cp);
      }
      return NAMED_ENTITIES[body] ?? m;
    }),
  );
}

// ---------- Hex ----------

export function bytesToHex(bytes: Uint8Array, sep = ''): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(sep);
}

/** Accepts "48656c6c6f", "48 65 6c", "48:65:6C", "0x48 0x65", "0x48656c". */
export function hexToBytes(input: string): Uint8Array | null {
  const s = input
    .trim()
    .replace(/0x/gi, '')
    .replace(/[\s:,-]+/g, '');
  if (!/^[0-9a-fA-F]*$/.test(s) || s.length % 2 !== 0) return null;
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function hexEncode(text: string, sep = ''): Result {
  const r = utf8Bytes(text);
  return r.ok ? ok(bytesToHex(r.bytes!, sep)) : r;
}

export function hexDecode(text: string): Result {
  const bytes = hexToBytes(text);
  if (!bytes)
    return fail(
      "That isn't valid hex: use pairs of 0–9 a–f (spaces, colons, dashes and 0x are fine).",
    );
  return utf8Decode(bytes);
}

// ---------- JWT ----------

export interface JwtParts {
  header: string;
  payload: string;
  signature: string;
}

/** Decode a JWT's header and payload as Base64url JSON. The signature is NOT verified. */
export function decodeJwt(
  token: string,
): { ok: true; parts: JwtParts } | { ok: false; error: string } {
  const m = /^(?:Bearer\s+)?([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]*)$/.exec(
    token.trim(),
  );
  if (!m) return { ok: false, error: 'A JWT is three Base64url parts separated by dots.' };
  const part = (p: string, name: string): string | { error: string } => {
    const r = base64Decode(p);
    if (!r.ok) return { error: `${name}: ${r.error}` };
    try {
      return JSON.stringify(JSON.parse(r.text), null, 2);
    } catch {
      return { error: `${name} isn't JSON.` };
    }
  };
  const header = part(m[1]!, 'Header');
  if (typeof header !== 'string') return { ok: false, error: header.error };
  const payload = part(m[2]!, 'Payload');
  if (typeof payload !== 'string') return { ok: false, error: payload.error };
  return { ok: true, parts: { header, payload, signature: m[3]! } };
}

// ---------- Dispatch ----------

export interface Flags {
  /** Base64url output (encode). */
  urlSafe: boolean;
  /** URL mode: encode/decode a full URL (keeps :/?#&=) instead of a component. */
  fullUrl: boolean;
}

export function run(mode: Mode, dir: Direction, text: string, f: Flags): Result {
  switch (mode) {
    case 'base64':
      return dir === 'encode' ? base64Encode(text, f.urlSafe) : base64Decode(text);
    case 'url':
      return dir === 'encode' ? urlEncode(text, f.fullUrl) : urlDecode(text, f.fullUrl);
    case 'html':
      return dir === 'encode' ? htmlEncode(text) : htmlDecode(text);
    case 'hex':
      return dir === 'encode' ? hexEncode(text) : hexDecode(text);
    case 'jwt': {
      if (dir === 'encode')
        return fail('JWTs are signed by the issuer; this tool only decodes them.');
      const r = decodeJwt(text);
      return r.ok ? ok(`${r.parts.header}\n${r.parts.payload}`) : fail(r.error);
    }
  }
}

/** Pick mode and direction for text arriving from Paste & detect. */
export function guessMode(text: string): { mode: Mode; dir: Direction } | null {
  for (const d of detect(text)) {
    if (d.kind === 'jwt') return { mode: 'jwt', dir: 'decode' };
    if (d.kind === 'base64') return { mode: 'base64', dir: 'decode' };
    if (d.kind === 'urlencoded') return { mode: 'url', dir: 'decode' };
  }
  return null;
}
