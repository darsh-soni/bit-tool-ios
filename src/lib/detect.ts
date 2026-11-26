/**
 * Paste & detect: classify a pasted string into the input kinds tools accept.
 * Pure functions, no DOM. Thoroughly unit-tested in detect.test.ts.
 */

export type InputKind =
  | 'headers'
  | 'jwt'
  | 'guid'
  | 'cidr'
  | 'ipv4'
  | 'ipv6'
  | 'mac'
  | 'email'
  | 'unixtime'
  | 'urlencoded'
  | 'domain'
  | 'base64';

export const KIND_LABELS: Record<InputKind, string> = {
  headers: 'Email headers',
  jwt: 'JWT',
  guid: 'GUID',
  cidr: 'CIDR / subnet',
  ipv4: 'IPv4 address',
  ipv6: 'IPv6 address',
  mac: 'MAC address',
  email: 'Email address',
  unixtime: 'Unix time',
  urlencoded: 'URL-encoded text',
  domain: 'Domain',
  base64: 'Base64',
};

export interface Detection {
  kind: InputKind;
  /** Normalised value to pass to a tool. */
  value: string;
  /** Short human hint, e.g. decoded preview or ISO time. */
  hint?: string;
}

// ---------- IPv4 ----------

export function parseIPv4(s: string): number[] | null {
  const parts = s.split('.');
  if (parts.length !== 4) return null;
  const out: number[] = [];
  for (const p of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    out.push(n);
  }
  return out;
}

export const isIPv4 = (s: string): boolean => parseIPv4(s) !== null;

/** Convert a dotted mask to a prefix length, or null if not a contiguous mask. */
export function maskToPrefix(mask: string): number | null {
  const o = parseIPv4(mask);
  if (!o) return null;
  const n = ((o[0]! << 24) | (o[1]! << 16) | (o[2]! << 8) | o[3]!) >>> 0;
  const inv = ~n >>> 0;
  // Contiguous ones then zeros  <=>  inverted is 2^k - 1.
  if ((inv & (inv + 1)) !== 0) return null;
  let bits = 0;
  for (let v = n; v; v = (v << 1) >>> 0) bits++;
  return bits;
}

// ---------- IPv6 ----------

/** Parse an IPv6 address (zone id and brackets allowed) into 8 16-bit groups. */
export function parseIPv6(input: string): number[] | null {
  let s = input.trim();
  if (s.startsWith('[') && s.endsWith(']')) s = s.slice(1, -1);
  const pct = s.indexOf('%');
  if (pct !== -1) {
    if (pct === s.length - 1) return null;
    s = s.slice(0, pct);
  }
  if (!s.includes(':')) return null;
  const halves = s.split('::');
  if (halves.length > 2) return null;

  const parseSide = (side: string, allowV4Tail: boolean): number[] | null => {
    if (side === '') return [];
    const parts = side.split(':');
    const groups: number[] = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]!;
      const last = i === parts.length - 1;
      if (last && allowV4Tail && p.includes('.')) {
        const v4 = parseIPv4(p);
        if (!v4) return null;
        groups.push((v4[0]! << 8) | v4[1]!, (v4[2]! << 8) | v4[3]!);
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(p)) return null;
        groups.push(parseInt(p, 16));
      }
    }
    return groups;
  };

  if (halves.length === 2) {
    const left = parseSide(halves[0]!, false);
    const right = parseSide(halves[1]!, true);
    if (!left || !right) return null;
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    return [...left, ...new Array<number>(missing).fill(0), ...right];
  }
  const all = parseSide(s, true);
  return all && all.length === 8 ? all : null;
}

export const isIPv6 = (s: string): boolean => parseIPv6(s) !== null;

/** RFC 5952 canonical text form. */
export function formatIPv6(groups: number[]): string {
  // Find the longest run (length >= 2) of zero groups.
  let bestStart = -1;
  let bestLen = 0;
  for (let i = 0; i < 8;) {
    if (groups[i] === 0) {
      let j = i;
      while (j < 8 && groups[j] === 0) j++;
      if (j - i > bestLen && j - i >= 2) {
        bestStart = i;
        bestLen = j - i;
      }
      i = j;
    } else i++;
  }
  const hex = groups.map((g) => g.toString(16));
  if (bestStart === -1) return hex.join(':');
  const left = hex.slice(0, bestStart).join(':');
  const right = hex.slice(bestStart + bestLen).join(':');
  return `${left}::${right}`;
}

// ---------- Domains & email ----------

const FILE_EXTENSIONS = new Set(
  'txt html htm exe msi ps1 psm1 bat cmd vbs pdf doc docx xls xlsx ppt pptx png jpg jpeg gif bmp svg zip rar 7z log csv json xml yaml yml js ts dll sys ini cfg conf md mp3 mp4 wav iso img vhd vhdx ova reg tmp bak'.split(
    ' ',
  ),
);

const LABEL = /^(?!-)[a-z0-9_-]{1,63}(?<!-)$/;
const TLD = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;

/** Validate and normalise a hostname (lowercase, punycode, no trailing dot). */
export function normaliseDomain(input: string): string | null {
  let s = input.trim().replace(/\.$/, '');
  if (!s || s.length > 253 || /\s/.test(s)) return null;
  // Internationalised names: let the URL parser produce punycode.
  if (/[^\p{ASCII}]/u.test(s)) {
    try {
      s = new URL(`http://${s}`).hostname;
    } catch {
      return null;
    }
  }
  s = s.toLowerCase();
  const labels = s.split('.');
  if (labels.length < 2) return null;
  const tld = labels[labels.length - 1]!;
  if (!TLD.test(tld)) return null;
  if (!labels.every((l) => LABEL.test(l))) return null;
  if (labels.length === 2 && FILE_EXTENSIONS.has(tld)) return null;
  return s;
}

export const isDomain = (s: string): boolean => normaliseDomain(s) !== null;

export function normaliseEmail(input: string): string | null {
  let s = input.trim();
  const angle = /<([^<>\s]+@[^<>\s]+)>\s*$/.exec(s);
  if (angle) s = angle[1]!;
  s = s.replace(/^mailto:/i, '');
  const at = s.lastIndexOf('@');
  if (at <= 0) return null;
  const local = s.slice(0, at);
  const domain = normaliseDomain(s.slice(at + 1));
  if (!domain) return null;
  if (local.length > 64 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return null;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  return `${local}@${domain}`;
}

// ---------- MAC ----------

export function normaliseMac(input: string): string | null {
  const s = input.trim();
  let hex: string | null = null;
  if (/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(s) || /^([0-9a-f]{2}-){5}[0-9a-f]{2}$/i.test(s)) {
    hex = s.replace(/[:-]/g, '');
  } else if (/^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i.test(s)) {
    hex = s.replace(/\./g, '');
  } else if (/^[0-9a-f]{12}$/i.test(s)) {
    hex = s;
  }
  if (!hex) return null;
  return hex.toLowerCase().match(/../g)!.join(':');
}

// ---------- GUID ----------

export function normaliseGuid(input: string): string | null {
  let s = input.trim().replace(/^urn:uuid:/i, '');
  if (s.startsWith('{') && s.endsWith('}')) s = s.slice(1, -1);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
    ? s.toLowerCase()
    : null;
}

// ---------- Base64 / JWT ----------

function base64ToBytes(s: string, url = false): Uint8Array | null {
  let b = url ? s.replace(/-/g, '+').replace(/_/g, '/') : s;
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b)) return null;
  const rem = b.replace(/=+$/, '').length % 4;
  if (rem === 1) return null;
  if (url) b = b.replace(/=+$/, '') + '='.repeat((4 - rem) % 4);
  else if (b.length % 4 !== 0) return null;
  try {
    const bin = atob(b);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** Decode bytes as UTF-8 only if they look like human-readable text. */
function printableText(bytes: Uint8Array): string | null {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F�]/.test(text)) return null;
  return text;
}

export function decodeJwtPart(part: string): Record<string, unknown> | null {
  const bytes = base64ToBytes(part, true);
  if (!bytes) return null;
  const text = printableText(bytes);
  if (!text) return null;
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function detectJwt(s: string): Detection | null {
  const m = /^(?:Bearer\s+)?([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]*)$/.exec(s);
  if (!m) return null;
  const header = decodeJwtPart(m[1]!);
  if (!header || (!('alg' in header) && !('typ' in header))) return null;
  if (!decodeJwtPart(m[2]!)) return null;
  const token = `${m[1]}.${m[2]}.${m[3]}`;
  return { kind: 'jwt', value: token, hint: `alg ${String(header.alg ?? '?')}` };
}

function detectBase64(s: string): Detection | null {
  const compact = s.replace(/\s+/g, '');
  if (compact.length < 8) return null;
  const isUrlSafe = /[-_]/.test(compact) && !/[+/]/.test(compact);
  const bytes = base64ToBytes(compact, isUrlSafe);
  if (!bytes || bytes.length === 0) return null;
  const text = printableText(bytes);
  if (text && text.trim().length >= 3) {
    const preview = text.length > 40 ? `${text.slice(0, 40)}…` : text;
    return { kind: 'base64', value: compact, hint: `“${preview.replace(/\s+/g, ' ')}”` };
  }
  // Binary payloads (certs, keys): only claim long, mixed-alphabet strings.
  if (
    !isUrlSafe &&
    compact.length >= 20 &&
    /[A-Z]/.test(compact) &&
    /[a-z]/.test(compact) &&
    /[0-9+/]/.test(compact)
  ) {
    return { kind: 'base64', value: compact, hint: `${bytes.length} bytes (binary)` };
  }
  return null;
}

// ---------- Headers ----------

const STRONG_HEADERS = new Set([
  'received',
  'authentication-results',
  'arc-authentication-results',
  'message-id',
  'return-path',
  'dkim-signature',
  'received-spf',
  'x-originating-ip',
  'x-ms-exchange-organization-authas',
]);

function detectHeaders(s: string): Detection | null {
  const lines = s.split(/\r?\n/);
  if (lines.length < 3) return null;
  let count = 0;
  let strong = false;
  for (const line of lines) {
    const m = /^([A-Za-z][A-Za-z0-9-]*):(\s|$)/.exec(line);
    if (m) {
      count++;
      if (STRONG_HEADERS.has(m[1]!.toLowerCase())) strong = true;
    }
  }
  return count >= 3 && strong ? { kind: 'headers', value: s, hint: `${count} header lines` } : null;
}

// ---------- Unix time ----------

const MIN_S = 946684800; // 2000-01-01
const MAX_S = 4102444800; // 2100-01-01

function detectUnixTime(s: string): Detection | null {
  if (!/^\d{9,13}$/.test(s)) return null;
  const n = Number(s);
  if (s.length <= 10 && n >= MIN_S && n <= MAX_S) {
    return { kind: 'unixtime', value: s, hint: `${new Date(n * 1000).toISOString()} (seconds)` };
  }
  if (s.length >= 12 && n >= MIN_S * 1000 && n <= MAX_S * 1000) {
    return { kind: 'unixtime', value: s, hint: `${new Date(n).toISOString()} (milliseconds)` };
  }
  return null;
}

// ---------- URL-encoded / URLs ----------

function detectUrlEncoded(s: string): Detection | null {
  if (!/%[0-9A-Fa-f]{2}/.test(s)) return null;
  try {
    const decoded = decodeURIComponent(s.replace(/\+/g, ' '));
    if (decoded === s) return null;
    const preview = decoded.length > 50 ? `${decoded.slice(0, 50)}…` : decoded;
    return { kind: 'urlencoded', value: s, hint: preview };
  } catch {
    return null;
  }
}

/** Extract a hostname from a URL-ish string (with or without scheme). */
function hostFromUrl(s: string): string | null {
  let candidate = s;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    if (!/^[^\s/@]+\.[^\s/@]+\/\S*$/.test(candidate) && !/^[^\s/@]+:\d+$/.test(candidate)) {
      return null;
    }
    candidate = `https://${candidate}`;
  }
  try {
    const u = new URL(candidate);
    if (!/^https?:$|^ftp:$|^wss?:$/.test(u.protocol)) return null;
    return u.hostname.replace(/^\[|\]$/g, '');
  } catch {
    return null;
  }
}

// ---------- Entry point ----------

function stripWrapping(s: string): string {
  let t = s.trim();
  for (let i = 0; i < 2; i++) {
    const first = t[0];
    const last = t[t.length - 1];
    if (
      t.length >= 2 &&
      ((first === '"' && last === '"') ||
        (first === "'" && last === "'") ||
        (first === '`' && last === '`') ||
        (first === '“' && last === '”'))
    ) {
      t = t.slice(1, -1).trim();
    }
  }
  return t;
}

/**
 * Classify pasted text. Returns every plausible kind, most specific first.
 * Empty array means "not recognised".
 */
export function detect(input: string): Detection[] {
  const raw = input.replace(/\u200B/g, '');
  if (!raw.trim()) return [];
  const out: Detection[] = [];
  const add = (d: Detection | null) => {
    if (d && !out.some((o) => o.kind === d.kind)) out.push(d);
  };

  // Multi-line inputs: email headers, or wrapped base64.
  if (/\n/.test(raw.trim())) {
    add(detectHeaders(raw.trim()));
    if (out.length === 0) add(detectBase64(raw));
    return out;
  }

  const s = stripWrapping(raw);

  // IPv4 with a dotted mask: "10.0.0.5 255.255.255.0" or "10.0.0.5/255.255.255.0".
  const ipMask = /^(\S+)[\s/]+(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (ipMask && isIPv4(ipMask[1]!)) {
    const prefix = maskToPrefix(ipMask[2]!);
    if (prefix !== null)
      add({ kind: 'cidr', value: `${ipMask[1]}/${prefix}`, hint: `mask ${ipMask[2]}` });
    return out;
  }
  if (/\s/.test(s) && !/^Bearer\s/.test(s) && !/<[^>]+@[^>]+>$/.test(s)) {
    // Free text with spaces: only URL-encoded text is meaningful.
    add(detectUrlEncoded(s));
    return out;
  }

  add(detectJwt(s));
  const guid = normaliseGuid(s);
  if (guid) add({ kind: 'guid', value: guid });

  const cidr = /^(.+)\/(\d{1,3})$/.exec(s);
  if (cidr) {
    const p = Number(cidr[2]);
    if (isIPv4(cidr[1]!) && p <= 32) add({ kind: 'cidr', value: `${cidr[1]}/${p}` });
    const v6 = parseIPv6(cidr[1]!);
    if (v6 && p <= 128) add({ kind: 'cidr', value: `${formatIPv6(v6)}/${p}` });
  }

  if (isIPv4(s)) add({ kind: 'ipv4', value: s });
  const v6 = parseIPv6(s);
  if (v6 && !normaliseMac(s)) add({ kind: 'ipv6', value: formatIPv6(v6) });

  const mac = normaliseMac(s);
  if (mac) add({ kind: 'mac', value: mac });

  const email = normaliseEmail(s);
  if (email) add({ kind: 'email', value: email });

  add(detectUnixTime(s));
  add(detectUrlEncoded(s));

  if (!email && !out.some((o) => o.kind === 'cidr')) {
    const domain = normaliseDomain(s);
    if (domain && !isIPv4(s)) add({ kind: 'domain', value: domain });
    else {
      const host = hostFromUrl(s);
      if (host) {
        if (isIPv4(host)) add({ kind: 'ipv4', value: host, hint: 'from URL' });
        else if (isIPv6(host))
          add({ kind: 'ipv6', value: formatIPv6(parseIPv6(host)!), hint: 'from URL' });
        else {
          const d = normaliseDomain(host);
          if (d) add({ kind: 'domain', value: d, hint: 'from URL' });
        }
      }
    }
  }

  if (
    !out.some(
      (o) => o.kind === 'jwt' || o.kind === 'guid' || o.kind === 'mac' || o.kind === 'unixtime',
    )
  ) {
    add(detectBase64(s));
  }
  return out;
}
