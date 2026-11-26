import { describe, expect, it } from 'vitest';
import {
  explainStatus,
  formatDay,
  gradeDnssec,
  gradeExpiry,
  gradeHolds,
  gradeTransferLock,
  planWhois,
} from './logic';

describe('planWhois', () => {
  it('domains, with parent fallbacks', () => {
    expect(planWhois('Example.com')).toEqual({
      kind: 'domain',
      name: 'example.com',
      candidates: ['example.com'],
    });
    expect(planWhois('www.shop.example.co.uk')).toMatchObject({
      candidates: ['www.shop.example.co.uk', 'shop.example.co.uk', 'example.co.uk', 'co.uk'],
    });
  });
  it('emails and URLs', () => {
    expect(planWhois('jane@example.com')).toMatchObject({ kind: 'domain', name: 'example.com' });
    expect(planWhois('https://www.example.com/path?q=1')).toMatchObject({
      name: 'www.example.com',
    });
    expect(planWhois('https://192.0.2.1/x')).toEqual({ kind: 'ip', ip: '192.0.2.1' });
  });
  it('IPs', () => {
    expect(planWhois('198.51.100.7')).toEqual({ kind: 'ip', ip: '198.51.100.7' });
    expect(planWhois('2001:db8::1')).toEqual({ kind: 'ip', ip: '2001:db8::1' });
    expect(planWhois('[2001:db8::1]')).toEqual({ kind: 'ip', ip: '2001:db8::1' });
  });
  it('invalid', () => {
    expect(planWhois('')).toEqual({ kind: 'invalid' });
    expect(planWhois('not a domain')).toEqual({ kind: 'invalid' });
    expect(planWhois('localhost')).toEqual({ kind: 'invalid' });
  });
});

describe('gradeExpiry', () => {
  const now = new Date('2026-11-26T12:00:00Z');
  it('OK with plenty of time', () => {
    expect(gradeExpiry('2027-11-26T12:00:00Z', now)).toEqual({
      status: 'ok',
      days: 365,
      text: '365 days left',
    });
  });
  it('Warn under 30 days', () => {
    expect(gradeExpiry('2026-12-20T12:00:00Z', now)).toMatchObject({ status: 'warn', days: 24 });
    expect(gradeExpiry('2026-11-27T13:00:00Z', now)).toMatchObject({
      status: 'warn',
      text: '1 day left',
    });
    expect(gradeExpiry('2026-12-26T11:00:00Z', now)!.status).toBe('warn');
    expect(gradeExpiry('2026-12-26T12:00:00Z', now)!.status).toBe('ok');
  });
  it('Fail when expired', () => {
    expect(gradeExpiry('2026-11-20T12:00:00Z', now)).toEqual({
      status: 'fail',
      days: -6,
      text: 'Expired 6 days ago',
    });
    expect(gradeExpiry('2026-11-26T11:00:00Z', now)!.text).toBe('Expired 1 day ago');
    expect(gradeExpiry('2026-11-26T12:00:00Z', now)!.status).toBe('fail');
  });
  it('null for missing or bad dates', () => {
    expect(gradeExpiry(undefined, now)).toBeNull();
    expect(gradeExpiry('soon', now)).toBeNull();
  });
});

describe('formatDay', () => {
  it('formats', () => {
    expect(formatDay('1995-08-14T04:00:00Z')).toBe('1995-08-14');
    expect(formatDay('junk')).toBe('junk');
    expect(formatDay(undefined)).toBeUndefined();
  });
});

describe('explainStatus', () => {
  it('handles RDAP and EPP spellings', () => {
    expect(explainStatus('client transfer prohibited').label).toBe('Client transfer prohibited');
    expect(explainStatus('clientTransferProhibited').text).toContain('Registrar lock');
    expect(
      explainStatus('clientTransferProhibited https://icann.org/epp#clientTransferProhibited')
        .label,
    ).toBe('Client transfer prohibited');
    expect(explainStatus('server hold').text).toContain('doesn’t resolve');
    expect(explainStatus('redemption period').label).toBe('Redemption period');
    expect(explainStatus('active').text).toBe('Normal; no restrictions.');
  });
  it('passes unknown statuses through', () => {
    expect(explainStatus('something new')).toEqual({
      raw: 'something new',
      label: 'something new',
      text: 'Registry status.',
    });
  });
});

describe('gradeTransferLock', () => {
  it('OK when locked', () => {
    expect(gradeTransferLock(['client transfer prohibited'])).toEqual({
      status: 'ok',
      summary: 'Locked (registrar).',
    });
    expect(
      gradeTransferLock(['clientTransferProhibited', 'serverTransferProhibited']).summary,
    ).toBe('Locked (registrar and registry).');
    expect(gradeTransferLock(['server transfer prohibited']).status).toBe('ok');
  });
  it('Warn when unlocked', () => {
    const g = gradeTransferLock(['active']);
    expect(g.status).toBe('warn');
    expect(g.fix).toContain('clientTransferProhibited');
    expect(gradeTransferLock([]).status).toBe('warn');
  });
});

describe('gradeHolds', () => {
  it('flags holds and deletion', () => {
    expect(gradeHolds(['client hold'])).toMatchObject({ status: 'fail', summary: 'Client hold' });
    expect(gradeHolds(['redemption period', 'pending delete'])!.summary).toBe(
      'Redemption period, Pending delete',
    );
    expect(gradeHolds(['active', 'client transfer prohibited'])).toBeNull();
  });
});

describe('gradeDnssec', () => {
  it('grades', () => {
    expect(gradeDnssec(true)!.status).toBe('ok');
    expect(gradeDnssec(false)!.status).toBe('info');
    expect(gradeDnssec(undefined)).toBeNull();
  });
});
