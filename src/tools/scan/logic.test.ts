import { describe, expect, it } from 'vitest';
import { createDeduper, formatWhen, httpUrl, isWifiPayload, redactForHistory } from './logic';

describe('createDeduper', () => {
  it('accepts the first read and ignores repeats inside the window', () => {
    const fresh = createDeduper(3000);
    expect(fresh('SN1', 'code_128', 0)).toBe(true);
    expect(fresh('SN1', 'code_128', 100)).toBe(false);
    expect(fresh('SN1', 'code_128', 2000)).toBe(false);
  });

  it('keeps suppressing while the code stays in view, then reads again after a gap', () => {
    const fresh = createDeduper(3000);
    expect(fresh('SN1', 'code_128', 0)).toBe(true);
    for (let t = 120; t < 10_000; t += 120) expect(fresh('SN1', 'code_128', t)).toBe(false);
    expect(fresh('SN1', 'code_128', 10_000 + 3000)).toBe(true);
  });

  it('treats different values and formats independently', () => {
    const fresh = createDeduper(3000);
    expect(fresh('SN1', 'code_128', 0)).toBe(true);
    expect(fresh('SN2', 'code_128', 10)).toBe(true);
    expect(fresh('SN1', 'qr_code', 20)).toBe(true);
    expect(fresh('SN1', 'code_128', 30)).toBe(false);
  });

  it('accepts exactly at the window edge', () => {
    const fresh = createDeduper(1000);
    fresh('a', 'qr_code', 0);
    expect(fresh('a', 'qr_code', 1000)).toBe(true);
  });
});

describe('redactForHistory', () => {
  it('leaves ordinary text alone', () => {
    expect(redactForHistory('SN-ABC12345')).toBe('SN-ABC12345');
    expect(redactForHistory('https://example.com/P:x;')).toBe('https://example.com/P:x;');
  });

  it('drops the password field wherever it sits', () => {
    expect(redactForHistory('WIFI:T:WPA;S:Guest;P:secret123;;')).toBe('WIFI:T:WPA;S:Guest;;');
    expect(redactForHistory('WIFI:P:secret;S:Guest;T:WPA;;')).toBe('WIFI:S:Guest;T:WPA;;');
    expect(redactForHistory('WIFI:S:Guest;T:WPA;P:secret')).toBe('WIFI:S:Guest;T:WPA;;');
  });

  it('handles escaped separators in the password and SSID', () => {
    expect(redactForHistory('WIFI:S:Guest;P:se\\;cr\\:et;;')).toBe('WIFI:S:Guest;;');
    expect(redactForHistory('WIFI:S:a\\;P:b;T:WPA;;')).toBe('WIFI:S:a\\;P:b;T:WPA;;');
  });

  it('is case-insensitive on the prefix and key', () => {
    expect(redactForHistory('wifi:s:Guest;p:pw;;')).toBe('wifi:s:Guest;;');
  });
});

describe('isWifiPayload / httpUrl', () => {
  it('spots Wi-Fi payloads', () => {
    expect(isWifiPayload('WIFI:S:x;;')).toBe(true);
    expect(isWifiPayload(' wifi:S:x;;')).toBe(true);
    expect(isWifiPayload('SN123')).toBe(false);
  });

  it('accepts only http(s) URLs', () => {
    expect(httpUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(httpUrl('http://example.com')).toBe('http://example.com/');
    expect(httpUrl('javascript:alert(1)')).toBeNull();
    expect(httpUrl('example.com')).toBeNull();
    expect(httpUrl('https://exa mple.com')).toBeNull();
  });
});

describe('formatWhen', () => {
  const now = new Date(2026, 10, 26, 15, 0).getTime();
  it('shows only the time today', () => {
    expect(formatWhen(new Date(2026, 10, 26, 9, 5).getTime(), now)).toBe('09:05');
  });
  it('adds the date on other days', () => {
    expect(formatWhen(new Date(2026, 10, 25, 23, 59).getTime(), now)).toMatch(/^Nov\.? 25 23:59$/);
  });
});
