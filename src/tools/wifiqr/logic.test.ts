import { describe, expect, it } from 'vitest';
import {
  buildWifi,
  escapeWifi,
  parseWifi,
  securityLabel,
  toSecurity,
  validate,
  type Security,
} from './logic';

describe('parseWifi', () => {
  it('parses the common form', () => {
    expect(parseWifi('WIFI:T:WPA;S:Guest;P:correct horse;;')).toEqual({
      ssid: 'Guest',
      security: 'WPA',
      password: 'correct horse',
      hidden: false,
    });
  });

  it('accepts any field order, lower-case keys and a missing trailing ;;', () => {
    expect(parseWifi('wifi:p:pw12345678;h:true;s:Office;t:sae')).toEqual({
      ssid: 'Office',
      security: 'SAE',
      password: 'pw12345678',
      hidden: true,
    });
    expect(parseWifi('WIFI:S:Cafe;T:nopass;')).toMatchObject({ security: 'nopass', password: '' });
  });

  it('unescapes \\ ; , : and "', () => {
    const c = parseWifi('WIFI:T:WPA;S:My\\;Net\\,\\:\\"x\\"\\\\;P:p\\;a\\:s\\,s\\\\w\\"d;;');
    expect(c?.ssid).toBe('My;Net,:"x"\\');
    expect(c?.password).toBe('p;a:s,s\\w"d');
  });

  it('strips unescaped enclosing quotes', () => {
    expect(parseWifi('WIFI:S:"ABCDEF";T:WPA;P:"12345678";;')).toMatchObject({
      ssid: 'ABCDEF',
      password: '12345678',
    });
  });

  it('infers security when T is missing', () => {
    expect(parseWifi('WIFI:S:Open;;')?.security).toBe('nopass');
    expect(parseWifi('WIFI:S:Net;P:12345678;;')?.security).toBe('WPA');
  });

  it('keeps enterprise types and the first value of duplicate keys', () => {
    expect(parseWifi('WIFI:T:WPA2-EAP;S:Corp;E:PEAP;I:user;;')?.security).toBe('WPA2-EAP');
    expect(parseWifi('WIFI:S:First;S:Second;;')?.ssid).toBe('First');
  });

  it('keeps colons inside values', () => {
    expect(parseWifi('WIFI:S:a:b;T:nopass;;')?.ssid).toBe('a:b');
  });

  it('rejects non-Wi-Fi text and payloads without an SSID', () => {
    expect(parseWifi('https://example.com')).toBeNull();
    expect(parseWifi('WIFI:T:WPA;P:x;;')).toBeNull();
    expect(parseWifi('')).toBeNull();
  });
});

describe('buildWifi', () => {
  it('escapes and orders fields', () => {
    expect(buildWifi({ ssid: 'Guest', security: 'WPA', password: 'pa;ss', hidden: false })).toBe(
      'WIFI:T:WPA;S:Guest;P:pa\\;ss;;',
    );
    expect(buildWifi({ ssid: 'Hidden', security: 'SAE', password: '12345678', hidden: true })).toBe(
      'WIFI:T:SAE;S:Hidden;P:12345678;H:true;;',
    );
  });

  it('omits the password for open networks', () => {
    expect(
      buildWifi({ ssid: 'Cafe', security: 'nopass', password: 'ignored', hidden: false }),
    ).toBe('WIFI:T:nopass;S:Cafe;;');
  });

  it('round-trips awkward values', () => {
    const cases: { ssid: string; security: Security; password: string; hidden: boolean }[] = [
      { ssid: 'a;b,c:d"e\\f', security: 'WPA', password: '\\;,:"" spaces ', hidden: false },
      { ssid: 'Café ☕', security: 'SAE', password: 'pässwörd!', hidden: true },
      { ssid: 'ABCDEF', security: 'WEP', password: '0123456789', hidden: false },
      { ssid: 'Open', security: 'nopass', password: '', hidden: false },
    ];
    for (const c of cases) {
      expect(parseWifi(buildWifi(c))).toEqual(c);
    }
  });

  it('escapeWifi escapes only the reserved characters', () => {
    expect(escapeWifi('a\\b;c,d:e"f g')).toBe('a\\\\b\\;c\\,d\\:e\\"f g');
  });
});

describe('labels and validation', () => {
  it('labels security types', () => {
    expect(securityLabel('WPA')).toBe('WPA/WPA2 Personal');
    expect(securityLabel('SAE')).toBe('WPA3 Personal (SAE)');
    expect(securityLabel('nopass')).toBe('None (open network)');
    expect(securityLabel('WPA2-EAP')).toBe('WPA2-EAP (Enterprise)');
  });

  it('normalises T values for the generator', () => {
    expect(toSecurity('wpa2')).toBe('WPA');
    expect(toSecurity('WPA3')).toBe('SAE');
    expect(toSecurity('nopass')).toBe('nopass');
    expect(toSecurity(undefined)).toBe('WPA');
  });

  it('validates SSID and password lengths', () => {
    expect(validate({ ssid: '', security: 'WPA', password: '12345678' })).toMatch(/SSID/);
    expect(validate({ ssid: 'x'.repeat(33), security: 'nopass', password: '' })).toMatch(/32/);
    expect(validate({ ssid: 'Net', security: 'WPA', password: 'short' })).toMatch(/8 to 63/);
    expect(validate({ ssid: 'Net', security: 'WPA', password: 'g'.repeat(64) })).toMatch(/8 to 63/);
    expect(validate({ ssid: 'Net', security: 'WPA', password: 'ab'.repeat(32) })).toBeNull();
    expect(validate({ ssid: 'Net', security: 'SAE', password: '12345678' })).toBeNull();
    expect(validate({ ssid: 'Net', security: 'nopass', password: '' })).toBeNull();
    expect(validate({ ssid: 'Net', security: 'WEP', password: '123' })).toMatch(/WEP/);
  });
});
