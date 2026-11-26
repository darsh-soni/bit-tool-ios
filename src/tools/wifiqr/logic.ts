/**
 * Wi-Fi QR payloads (`WIFI:T:WPA;S:name;P:pass;H:true;;`), the de-facto format from ZXing
 * that iOS and Android cameras read. Pure, no DOM.
 */

export type Security = 'WPA' | 'SAE' | 'WEP' | 'nopass';

export interface WifiConfig {
  ssid: string;
  /** Raw T: value, uppercased except "nopass" (e.g. WPA, SAE, WEP, WPA2-EAP, nopass). */
  security: string;
  password: string;
  hidden: boolean;
}

export const SECURITY_OPTIONS: { value: Security; label: string }[] = [
  { value: 'WPA', label: 'WPA/WPA2' },
  { value: 'SAE', label: 'WPA3' },
  { value: 'WEP', label: 'WEP' },
  { value: 'nopass', label: 'None' },
];

export function securityLabel(t: string): string {
  const u = t.toUpperCase();
  if (u === 'NOPASS' || u === '') return 'None (open network)';
  if (u === 'WPA' || u === 'WPA2') return 'WPA/WPA2 Personal';
  if (u === 'SAE' || u === 'WPA3') return 'WPA3 Personal (SAE)';
  if (u === 'WEP') return 'WEP (insecure)';
  if (u.includes('EAP')) return `${t} (Enterprise)`;
  return t;
}

/** Normalise a T: value for the generator (unknown values fall back to WPA). */
export function toSecurity(t: string | undefined): Security {
  const u = (t ?? '').toUpperCase();
  if (u === 'NOPASS' || u === 'NONE' || u === 'OPEN') return 'nopass';
  if (u === 'SAE' || u === 'WPA3') return 'SAE';
  if (u === 'WEP') return 'WEP';
  return 'WPA';
}

/** Backslash-escape the characters the format reserves: \ ; , : " */
export function escapeWifi(value: string): string {
  return value.replace(/[\\;,:"]/g, (c) => `\\${c}`);
}

function unescapeWifi(value: string): string {
  return value.replace(/\\(.)/g, '$1');
}

/** Split on unescaped ";" and return [key, rawValue] pairs. */
function fields(body: string): [string, string][] {
  const out: [string, string][] = [];
  let cur = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (c === '\\' && i + 1 < body.length) {
      cur += c + body[i + 1];
      i++;
    } else if (c === ';') {
      if (cur) out.push(split(cur));
      cur = '';
    } else cur += c;
  }
  if (cur) out.push(split(cur));
  return out;
}

function split(f: string): [string, string] {
  const i = f.indexOf(':');
  return i === -1 ? [f.toUpperCase(), ''] : [f.slice(0, i).toUpperCase(), f.slice(i + 1)];
}

/** Some generators wrap values (notably hex-looking SSIDs) in unescaped double quotes. */
function unquote(raw: string): string {
  return raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"') && !raw.endsWith('\\"')
    ? raw.slice(1, -1)
    : raw;
}

/** Parse a WIFI: payload in any field order, with or without the trailing ";;". */
export function parseWifi(input: string): WifiConfig | null {
  const s = input.trim();
  if (!/^WIFI:/i.test(s)) return null;
  const map = new Map<string, string>();
  for (const [k, v] of fields(s.slice(5))) if (!map.has(k)) map.set(k, v);
  if (!map.has('S')) return null;
  const t = map.get('T') ?? '';
  const password = unescapeWifi(unquote(map.get('P') ?? ''));
  return {
    ssid: unescapeWifi(unquote(map.get('S')!)),
    security: t
      ? t.toLowerCase() === 'nopass'
        ? 'nopass'
        : t.toUpperCase()
      : password
        ? 'WPA'
        : 'nopass',
    password,
    hidden: /^true$/i.test(map.get('H') ?? ''),
  };
}

/** Build the escaped payload. Open networks carry no P:. */
export function buildWifi(c: {
  ssid: string;
  security: Security;
  password: string;
  hidden: boolean;
}): string {
  let s = `WIFI:T:${c.security};S:${escapeWifi(c.ssid)};`;
  if (c.security !== 'nopass') s += `P:${escapeWifi(c.password)};`;
  if (c.hidden) s += 'H:true;';
  return s + ';';
}

/** Problems that would make a generated code fail to join. */
export function validate(c: { ssid: string; security: Security; password: string }): string | null {
  if (!c.ssid) return 'Enter the network name (SSID).';
  if (new TextEncoder().encode(c.ssid).length > 32) return 'An SSID is at most 32 bytes.';
  if (c.security === 'WPA' || c.security === 'SAE') {
    if (!c.password) return 'Enter the password.';
    const hex64 = /^[0-9a-f]{64}$/i.test(c.password);
    if (!hex64 && (c.password.length < 8 || c.password.length > 63))
      return 'WPA passwords are 8 to 63 characters.';
  }
  if (c.security === 'WEP' && ![5, 13, 10, 26].includes(c.password.length))
    return 'WEP keys are 5 or 13 characters, or 10 or 26 hex digits.';
  return null;
}
