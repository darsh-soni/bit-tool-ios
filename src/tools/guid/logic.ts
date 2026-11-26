/** GUID / UUID: generate, format, validate (RFC 9562). Pure apart from the default RNG. */

export type Format = 'lower' | 'upper' | 'braced' | 'nodash' | 'urn';

export const FORMATS: { value: Format; label: string; example: string }[] = [
  { value: 'lower', label: 'lower', example: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' },
  { value: 'upper', label: 'UPPER', example: '3F2504E0-4F89-41D3-9A0C-0305E82C3301' },
  { value: 'braced', label: '{Braced}', example: '{3F2504E0-4F89-41D3-9A0C-0305E82C3301}' },
  { value: 'nodash', label: 'No dashes', example: '3f2504e04f8941d39a0c0305e82c3301' },
  { value: 'urn', label: 'URN', example: 'urn:uuid:3f2504e0-4f89-41d3-9a0c-0305e82c3301' },
];

export const MIN_COUNT = 1;
export const MAX_COUNT = 100;

export const clampCount = (n: number): number =>
  Number.isFinite(n) ? Math.min(MAX_COUNT, Math.max(MIN_COUNT, Math.round(n))) : 1;

/** Build a version 4 UUID from 16 random bytes (sets version and RFC variant bits). */
export function uuidV4FromBytes(bytes: Uint8Array): string {
  if (bytes.length !== 16) throw new RangeError('need 16 bytes');
  const b = Uint8Array.from(bytes);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Random v4 UUID: crypto.randomUUID where available (iOS 15.4+), else getRandomValues. */
export function newUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return uuidV4FromBytes(crypto.getRandomValues(new Uint8Array(16)));
}

export function formatGuid(canonical: string, f: Format): string {
  switch (f) {
    case 'lower':
      return canonical;
    case 'upper':
      return canonical.toUpperCase();
    case 'braced':
      return `{${canonical.toUpperCase()}}`;
    case 'nodash':
      return canonical.replace(/-/g, '');
    case 'urn':
      return `urn:uuid:${canonical}`;
  }
}

export type Variant =
  'NCS (reserved, legacy)' | 'RFC 9562 / 4122' | 'Microsoft (legacy COM)' | 'Reserved (future)';

export const VERSION_NAMES: Record<number, string> = {
  1: 'v1 — time + node (MAC)',
  2: 'v2 — DCE security',
  3: 'v3 — name-based (MD5)',
  4: 'v4 — random',
  5: 'v5 — name-based (SHA-1)',
  6: 'v6 — reordered time',
  7: 'v7 — Unix time + random',
  8: 'v8 — custom',
};

export interface GuidInfo {
  canonical: string;
  inputFormat: string;
  special?: 'nil' | 'max';
  version: number;
  versionName: string;
  variant: Variant;
  /** Embedded timestamp for v1, v6 and v7. */
  time?: Date;
}

export type Validation = { ok: true; info: GuidInfo } | { ok: false; error: string };

function variantOf(nibble: number): Variant {
  if (nibble < 0x8) return 'NCS (reserved, legacy)';
  if (nibble < 0xc) return 'RFC 9562 / 4122';
  if (nibble < 0xe) return 'Microsoft (legacy COM)';
  return 'Reserved (future)';
}

// 100-ns intervals between 1582-10-15 (Gregorian epoch) and 1970-01-01.
const GREGORIAN_OFFSET = 122_192_928_000_000_000n;

function embeddedTime(hex: string, version: number): Date | undefined {
  let ms: number;
  if (version === 7) {
    ms = parseInt(hex.slice(0, 12), 16);
  } else if (version === 1 || version === 6) {
    const t =
      version === 1
        ? BigInt(`0x${hex.slice(13, 16)}${hex.slice(8, 12)}${hex.slice(0, 8)}`)
        : BigInt(`0x${hex.slice(0, 12)}${hex.slice(13, 16)}`);
    ms = Number((t - GREGORIAN_OFFSET) / 10_000n);
  } else return undefined;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** Validate and describe any common GUID spelling. */
export function validateGuid(input: string): Validation {
  let s = input.trim();
  if (!s) return { ok: false, error: 'Empty.' };
  let inputFormat = 'plain';
  if (/^urn:uuid:/i.test(s)) {
    s = s.slice(9);
    inputFormat = 'URN';
  } else if (s.startsWith('{') && s.endsWith('}')) {
    s = s.slice(1, -1);
    inputFormat = 'braced';
  } else if (s.startsWith('(') && s.endsWith(')')) {
    s = s.slice(1, -1);
    inputFormat = 'parenthesised';
  }
  if (/^[0-9a-f]{32}$/i.test(s)) {
    inputFormat = inputFormat === 'plain' ? 'no dashes' : inputFormat;
  } else if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
    const bad = s.replace(/[0-9a-f-]/gi, '');
    if (bad) return { ok: false, error: `Not hex: “${[...new Set(bad)].join('')}”.` };
    const hexLen = s.replace(/-/g, '').length;
    if (hexLen !== 32) return { ok: false, error: `${hexLen} hex digits; a GUID has 32.` };
    return { ok: false, error: 'Dashes in the wrong place; expected 8-4-4-4-12.' };
  }
  const hex = s.replace(/-/g, '').toLowerCase();
  const canonical = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  if (/^0{32}$/.test(hex))
    return {
      ok: true,
      info: {
        canonical,
        inputFormat,
        special: 'nil',
        version: 0,
        versionName: 'Nil UUID (all zeros)',
        variant: 'NCS (reserved, legacy)',
      },
    };
  if (/^f{32}$/.test(hex))
    return {
      ok: true,
      info: {
        canonical,
        inputFormat,
        special: 'max',
        version: 15,
        versionName: 'Max UUID (all ones)',
        variant: 'Reserved (future)',
      },
    };
  const version = parseInt(hex[12]!, 16);
  const variant = variantOf(parseInt(hex[16]!, 16));
  const rfc = variant === 'RFC 9562 / 4122';
  const versionName = rfc
    ? (VERSION_NAMES[version] ?? `${version} — not defined by RFC 9562`)
    : `nibble ${version} (versions only apply to RFC-variant UUIDs)`;
  const time = rfc ? embeddedTime(hex, version) : undefined;
  return { ok: true, info: { canonical, inputFormat, version, versionName, variant, time } };
}
