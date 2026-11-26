/** JWT decoding and claim explanations. Pure; no signature verification (no keys, offline). */

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type JsonObject = { [k: string]: Json };

export interface DecodedJwt {
  header: JsonObject;
  payload: JsonObject;
  headerJson: string;
  payloadJson: string;
  /** Raw Base64url signature segment, as received. */
  signature: string;
  alg: string;
  warnings: string[];
}

export type DecodeResult = { ok: true; jwt: DecodedJwt } | { ok: false; error: string };

/** Strip "Bearer ", "Authorization:" prefixes, quotes and whitespace. */
export function normalizeToken(input: string): string {
  let s = input.trim();
  s = s.replace(/^authorization\s*:\s*/i, '');
  s = s.replace(/^bearer\s+/i, '');
  s = s.replace(/^["']|["']$/g, '');
  return s.replace(/\s+/g, '');
}

/** Base64url (or plain Base64) to bytes. Returns null on invalid input. */
export function base64UrlToBytes(seg: string): Uint8Array | null {
  const s = seg.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(s) || s.length % 4 === 1) return null;
  const padded = s + '='.repeat((4 - (s.length % 4)) % 4);
  try {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeJsonSegment(seg: string, what: string): JsonObject | string {
  const bytes = base64UrlToBytes(seg);
  if (!bytes) return `The ${what} isn't valid Base64url.`;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return `The ${what} isn't valid UTF-8 text.`;
  }
  try {
    const v = JSON.parse(text) as Json;
    if (v === null || typeof v !== 'object' || Array.isArray(v))
      return `The ${what} isn't a JSON object.`;
    return v;
  } catch {
    return `The ${what} isn't valid JSON.`;
  }
}

export function decodeJwt(input: string): DecodeResult {
  const token = normalizeToken(input);
  if (!token) return { ok: false, error: 'Paste a token.' };
  const parts = token.split('.');
  if (parts.length === 5)
    return {
      ok: false,
      error: 'This is an encrypted token (JWE). Its payload can only be read with the private key.',
    };
  if (parts.length !== 3)
    return {
      ok: false,
      error: `A JWT has three parts separated by dots (header.payload.signature); this has ${parts.length}.`,
    };
  const [h, p, sig] = parts as [string, string, string];
  const header = decodeJsonSegment(h, 'header');
  if (typeof header === 'string') return { ok: false, error: header };
  const payload = decodeJsonSegment(p, 'payload');
  if (typeof payload === 'string') return { ok: false, error: payload };
  const alg = typeof header.alg === 'string' ? header.alg : '';
  const warnings: string[] = [];
  if (alg.toLowerCase() === 'none')
    warnings.push(
      'alg is "none": this token is unsigned. Anyone can create or change it; never trust one in production.',
    );
  if (alg === '') warnings.push('The header has no alg, so treat the token as unsigned.');
  if (alg.toLowerCase() !== 'none' && alg !== '' && sig === '')
    warnings.push('The signature part is empty.');
  return {
    ok: true,
    jwt: {
      header,
      payload,
      headerJson: JSON.stringify(header, null, 2),
      payloadJson: JSON.stringify(payload, null, 2),
      signature: sig,
      alg: alg || '(missing)',
      warnings,
    },
  };
}

/** Plain-English meaning of standard JWT and common Microsoft Entra claims. */
export const CLAIM_INFO: Record<string, string> = {
  iss: 'Issuer: who created and signed the token',
  sub: 'Subject: the user or app the token is about',
  aud: 'Audience: the API or app the token is meant for',
  exp: 'Expires: the token is rejected after this time',
  nbf: 'Not before: the token is rejected before this time',
  iat: 'Issued at: when the token was created',
  jti: 'Token ID: unique ID, used to stop replay',
  tid: 'Tenant ID: the Entra tenant that issued the token',
  oid: 'Object ID: the user or service principal in the tenant',
  upn: 'User principal name (sign-in name)',
  preferred_username: 'Preferred user name (usually the sign-in name)',
  unique_name: 'Display sign-in name (older v1 tokens)',
  email: 'Email address',
  name: 'Display name',
  given_name: 'First name',
  family_name: 'Last name',
  roles: 'App roles granted to the user or app',
  groups: 'Group object IDs the user belongs to',
  scp: 'Delegated permissions (scopes) granted to the app',
  appid: 'Client app ID that requested the token (v1)',
  azp: 'Client app ID that requested the token (v2)',
  app_displayname: 'Client app name',
  appidacr: 'How the client app authenticated (0 public, 1 secret, 2 certificate)',
  azpacr: 'How the client app authenticated (0 public, 1 secret, 2 certificate)',
  ver: 'Token version (1.0 or 2.0)',
  idp: 'Identity provider that authenticated the user',
  ipaddr: 'IP address the user signed in from',
  amr: 'How the user authenticated (pwd, mfa, rsa…)',
  acr: 'Authentication context class',
  nonce: 'Nonce from the sign-in request (replay protection)',
  sid: 'Session ID',
  wids: 'Entra directory role template IDs held by the user',
  xms_cc: 'Client capabilities',
  auth_time: 'When the user last authenticated',
};

export const TIME_CLAIMS = ['exp', 'nbf', 'iat', 'auth_time'] as const;

export interface ClaimRow {
  key: string;
  value: string;
  meaning?: string;
}

/** Display string for a claim value: strings as-is, arrays comma-joined, objects as JSON. */
export function claimValue(v: Json): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v.join(', ');
  return JSON.stringify(v);
}

export function claimRows(payload: JsonObject): ClaimRow[] {
  return Object.entries(payload).map(([key, v]) => ({
    key,
    value: claimValue(v),
    meaning: CLAIM_INFO[key],
  }));
}

/** "3 h", "52 min", "2 d 4 h", "40 s". */
export function humanDuration(ms: number): string {
  const s = Math.round(Math.abs(ms) / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return m % 60 && h < 10 ? `${h} h ${m % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} d ${h % 24} h` : `${d} d`;
}

export type TokenState =
  | { kind: 'valid'; label: string }
  | { kind: 'expired'; label: string }
  | { kind: 'not-yet'; label: string }
  | { kind: 'no-exp'; label: string };

const num = (v: Json | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** Overall validity by time (signature NOT checked). */
export function tokenState(payload: JsonObject, now: number): TokenState {
  const exp = num(payload.exp);
  const nbf = num(payload.nbf);
  if (nbf !== null && nbf * 1000 > now)
    return { kind: 'not-yet', label: `Not valid for another ${humanDuration(nbf * 1000 - now)}` };
  if (exp === null) return { kind: 'no-exp', label: 'No expiry (exp) claim' };
  if (exp * 1000 <= now)
    return { kind: 'expired', label: `Expired ${humanDuration(now - exp * 1000)} ago` };
  return { kind: 'valid', label: `Valid for ${humanDuration(exp * 1000 - now)}` };
}

export interface TimeRow {
  key: string;
  epoch: number;
  local: string;
  utc: string;
  relative: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function formatUtc(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}

export function formatLocal(d: Date): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} (UTC${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)})`;
}

export function timeRows(payload: JsonObject, now: number): TimeRow[] {
  const out: TimeRow[] = [];
  for (const key of TIME_CLAIMS) {
    const v = num(payload[key]);
    if (v === null) continue;
    const d = new Date(v * 1000);
    const diff = v * 1000 - now;
    out.push({
      key,
      epoch: v,
      local: formatLocal(d),
      utc: formatUtc(d),
      relative: diff >= 0 ? `in ${humanDuration(diff)}` : `${humanDuration(diff)} ago`,
    });
  }
  return out;
}

/** Build an unsigned-looking sample token (fake signature) for the empty state. */
export function sampleJwt(now: number): string {
  const enc = (o: object) => bytesToBase64Url(new TextEncoder().encode(JSON.stringify(o)));
  const iat = Math.floor(now / 1000) - 600;
  const header = { typ: 'JWT', alg: 'RS256', kid: 'sample-key' };
  const payload = {
    aud: 'https://graph.microsoft.com',
    iss: 'https://sts.windows.net/00000000-0000-0000-0000-000000000000/',
    iat,
    nbf: iat,
    exp: iat + 3720,
    name: 'Alex Example',
    upn: 'alex@example.com',
    oid: '11111111-2222-3333-4444-555555555555',
    tid: '00000000-0000-0000-0000-000000000000',
    scp: 'User.Read Mail.Read',
    appid: '99999999-8888-7777-6666-555555555555',
    ver: '1.0',
  };
  return `${enc(header)}.${enc(payload)}.c2FtcGxlLXNpZ25hdHVyZS1ub3QtcmVhbA`;
}
