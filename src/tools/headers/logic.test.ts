import { describe, expect, it } from 'vitest';
import {
  analyze,
  authStatus,
  domainsAligned,
  extractAddress,
  formatDelay,
  getAll,
  looksLikeIPv6,
  parseAuthResults,
  parseForefront,
  parseHeaders,
  parseMailDate,
  parseReceived,
  sclMeaning,
  shortSummary,
} from './logic';
import { SAMPLE_HEADERS } from './sample';

describe('parseHeaders', () => {
  const h = parseHeaders(SAMPLE_HEADERS);

  it('unfolds continuation lines and stops at the body', () => {
    expect(h.find((x) => x.name === 'Subject')!.value).toBe('Invoice 1234 for November');
    expect(h.some((x) => x.name === 'Hello')).toBe(false);
    expect(getAll(h, 'received')).toHaveLength(4);
  });

  it('handles CRLF and skips an mbox From line', () => {
    const r = parseHeaders('From alex@example.com Mon\r\nSubject: Hi\r\n there\r\nX-A: 1\r\n');
    expect(r).toEqual([
      { name: 'Subject', value: 'Hi there' },
      { name: 'X-A', value: '1' },
    ]);
  });

  it('ignores leading blank lines', () => {
    expect(parseHeaders('\n\nTo: a@example.com\n')).toEqual([
      { name: 'To', value: 'a@example.com' },
    ]);
  });
});

describe('addresses', () => {
  it('extracts and compares', () => {
    expect(extractAddress('"Alex" <Alex@Example.com>')).toBe('alex@example.com');
    expect(extractAddress('billing@example.org')).toBe('billing@example.org');
    expect(extractAddress('<>')).toBeNull();
    expect(extractAddress(undefined)).toBeNull();
    expect(domainsAligned('bounce.example.com', 'example.com')).toBe(true);
    expect(domainsAligned('example.com', 'example.org')).toBe(false);
    expect(domainsAligned('notexample.com', 'example.com')).toBe(false);
  });
});

describe('parseMailDate', () => {
  it('parses RFC 5322 dates with offsets, zones and comments', () => {
    expect(parseMailDate('Wed, 25 Nov 2026 09:00:00 -0500')).toBe(Date.UTC(2026, 10, 25, 14));
    expect(parseMailDate('25 Nov 2026 14:00:02 +0000 (UTC)')).toBe(
      Date.UTC(2026, 10, 25, 14, 0, 2),
    );
    expect(parseMailDate('Wed, 25 Nov 2026 06:00:00 PST')).toBe(Date.UTC(2026, 10, 25, 14));
    expect(parseMailDate('Tue, 1 Dec 26 01:02 GMT')).toBe(Date.UTC(2026, 11, 1, 1, 2));
    expect(parseMailDate('Wed, 25 Nov 2026 19:30:00 +0530')).toBe(Date.UTC(2026, 10, 25, 14));
    expect(parseMailDate('not a date')).toBeNull();
    expect(parseMailDate('25 Foo 2026 10:00:00')).toBeNull();
  });
});

describe('authentication results', () => {
  it('maps results to statuses', () => {
    expect(authStatus('pass')).toBe('ok');
    expect(authStatus('SoftFail')).toBe('warn');
    expect(authStatus('neutral')).toBe('warn');
    expect(authStatus('fail')).toBe('fail');
    expect(authStatus('none')).toBe('fail');
    expect(authStatus('weird')).toBe('info');
  });

  it('parses clauses and skips the authserv-id', () => {
    const r = parseAuthResults(
      'mx.example.net; spf=softfail (sender IP is 203.0.113.9) smtp.mailfrom=example.org; dkim=none (message not signed) header.d=none; dmarc=fail action=quarantine header.from=example.com; compauth=fail reason=000',
      'Authentication-Results',
    );
    expect(r.map((x) => [x.method, x.result, x.status])).toEqual([
      ['spf', 'softfail', 'warn'],
      ['dkim', 'none', 'fail'],
      ['dmarc', 'fail', 'fail'],
      ['compauth', 'fail', 'fail'],
    ]);
    expect(r[0]!.detail).toBe('smtp.mailfrom=example.org');
    expect(r[3]!.detail).toBe('reason=000');
  });
});

describe('Received', () => {
  it('parses one header', () => {
    const r = parseReceived(
      'from smtp.example.com (smtp.example.com [192.0.2.25]) by mx1.example.net (Postfix) with ESMTPS id 4AbCdE for <sam@example.net>; Wed, 25 Nov 2026 14:00:02 +0000 (UTC)',
    );
    expect(r.from).toBe('smtp.example.com');
    expect(r.by).toBe('mx1.example.net');
    expect(r.with).toBe('ESMTPS');
    expect(r.ips).toEqual(['192.0.2.25']);
    expect(r.time).toBe(Date.UTC(2026, 10, 25, 14, 0, 2));
  });

  it('finds IPv6 and ignores version numbers', () => {
    const r = parseReceived(
      'from a.example.net (2001:db8:10::25) by b.example.net (IPv6:2001:db8:20::30) with Microsoft SMTP Server id 15.20.8158.17; Wed, 25 Nov 2026 14:01:47 +0000',
    );
    expect(r.ips).toEqual(['2001:db8:10::25', '2001:db8:20::30']);
    expect(looksLikeIPv6('14:01:47')).toBe(false);
    expect(looksLikeIPv6('2001:db8:0:0:0:0:0:1')).toBe(true);
    expect(looksLikeIPv6('::1')).toBe(true);
    expect(looksLikeIPv6('a::b::c')).toBe(false);
  });

  it('formats delays', () => {
    expect(formatDelay(2)).toBe('2 s');
    expect(formatDelay(103)).toBe('1 min 43 s');
    expect(formatDelay(3725)).toBe('1 h 2 min');
    expect(formatDelay(-90)).toBe('−1 min 30 s (clock skew)');
  });
});

describe('Microsoft 365', () => {
  it('SCL meanings', () => {
    expect(sclMeaning(-1).status).toBe('info');
    expect(sclMeaning(1).text).toBe('Not spam');
    expect(sclMeaning(5).status).toBe('warn');
    expect(sclMeaning(9).status).toBe('fail');
  });
  it('parses the Forefront report', () => {
    const f = parseForefront('CIP:192.0.2.25;CTRY:CA;SRV:;SFS:(1)(2);H:smtp.example.com;');
    expect(f).toEqual({
      CIP: '192.0.2.25',
      CTRY: 'CA',
      SRV: '',
      SFS: '(1)(2)',
      H: 'smtp.example.com',
    });
  });
});

describe('analyze (synthetic fixture)', () => {
  const a = analyze(SAMPLE_HEADERS)!;

  it('builds the summary', () => {
    expect(Object.fromEntries(a.summary)).toEqual({
      From: '"Alex Example" <alex@example.com>',
      'Reply-To': 'billing@example.org',
      'Return-Path': '<bounce+123@bounce.example.com>',
      To: 'Sam Sample <sam@example.net>',
      Subject: 'Invoice 1234 for November',
      Date: 'Wed, 25 Nov 2026 09:00:00 -0500',
      'Message-ID': '<abc123@example.com>',
    });
  });

  it('reads authentication results', () => {
    expect(a.auth.map((r) => `${r.method}=${r.result}`)).toEqual([
      'spf=pass',
      'dkim=pass',
      'dmarc=pass',
      'compauth=pass',
    ]);
    expect(a.auth[1]!.detail).toBe('header.d=example.com');
    expect(a.arc.map((r) => r.method)).toEqual(['spf', 'dkim', 'dmarc']);
  });

  it('orders the Received chain oldest first with delays', () => {
    expect(a.hops.map((h) => h.by)).toEqual([
      'smtp.example.com',
      'mx1.example.net',
      'filter.example.net',
      'mbx.example.net',
    ]);
    expect(a.hops.map((h) => h.delay)).toEqual([null, 2, 103, 2]);
    expect(a.hops.map((h) => h.slow)).toEqual([false, false, true, false]);
    expect(a.hops[0]!.ips).toEqual(['192.0.2.10']);
    expect(a.totalSeconds).toBe(107);
  });

  it('extracts Microsoft 365 hints', () => {
    const byLabel = Object.fromEntries(a.ms.map((m) => [m.label.split(' ')[0], m]));
    expect(byLabel.SCL!.value).toBe('1');
    expect(byLabel.CIP!.value).toBe('192.0.2.25');
    expect(byLabel.CTRY!.value).toBe('CA');
    expect(byLabel.SFV!.meaning).toBe('Not spam');
    expect(byLabel.CAT!.meaning).toBe('No category');
    expect(byLabel.DIR!.meaning).toBe('Inbound');
    expect(byLabel.BCL!.value).toBe('0');
    expect(byLabel.SRV).toBeUndefined();
  });

  it('warns about Reply-To but not an aligned Return-Path', () => {
    expect(a.warnings).toHaveLength(1);
    expect(a.warnings[0]).toMatch(/Reply-To \(billing@example\.org\) differs/);
    expect(shortSummary(a)).toBe('Headers: 4 hops, DMARC pass');
  });

  it('warns when Return-Path domain differs', () => {
    const b = analyze('From: a@example.com\nReturn-Path: <x@example.org>\n')!;
    expect(b.warnings[0]).toMatch(/Return-Path domain \(example\.org\)/);
    expect(shortSummary(b)).toBe('Headers: 0 hops');
  });

  it('returns null for non-header text', () => {
    expect(analyze('just some words')).toBeNull();
    expect(analyze('')).toBeNull();
  });
});
