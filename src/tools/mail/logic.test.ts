import { describe, expect, it } from 'vitest';
import {
  CNAME_SPECS,
  classifyMx,
  countSpfLookups,
  effectiveAll,
  exportRows,
  filterName,
  gradeAll,
  gradeCname,
  gradeDkim,
  gradeDmarc,
  gradeMx,
  gradeSpf,
  mailDomain,
  parseDkimTarget,
  parseDmarc,
  parseMx,
  parseSpf,
  summaryLine,
  worst,
  type Check,
  type MailAnswers,
  type TxtResolver,
} from './logic';

const D = 'example.com';
const M365_MX = '0 example-com.mail.protection.outlook.com.';

/** Fixture resolver: name → TXT values. Unknown names resolve to [] (void). */
function zone(
  records: Record<string, string[]>,
  fail: string[] = [],
): TxtResolver & {
  calls: string[];
} {
  const calls: string[] = [];
  const fn = async (name: string) => {
    calls.push(name);
    if (fail.includes(name)) throw new Error('SERVFAIL');
    return records[name] ?? [];
  };
  return Object.assign(fn, { calls });
}

const statusOf = (cs: Check[], id: string) => cs.find((c) => c.id === id)?.status;

describe('mailDomain', () => {
  it('accepts domains and emails', () => {
    expect(mailDomain('Example.COM')).toBe('example.com');
    expect(mailDomain('user@example.com')).toBe('example.com');
    expect(mailDomain('Jane <jane@sub.example.com>')).toBe('sub.example.com');
    expect(mailDomain('@example.com')).toBe('example.com');
  });
  it('rejects junk', () => {
    expect(mailDomain('')).toBeNull();
    expect(mailDomain('not a domain')).toBeNull();
    expect(mailDomain('192.0.2.1')).toBeNull();
  });
});

describe('MX', () => {
  it('parses records', () => {
    expect(parseMx('10 mx.example.com.')).toEqual({ pref: 10, host: 'mx.example.com' });
    expect(parseMx('0 .')).toEqual({ pref: 0, host: '' });
    expect(parseMx('junk')).toBeNull();
  });

  it('names third-party filters', () => {
    expect(filterName('us-smtp-inbound-1.mimecast.com')).toBe('Mimecast');
    expect(filterName('mx0a-001.pphosted.com')).toBe('Proofpoint');
    expect(filterName('mx1.ppe-hosted.com')).toBe('Proofpoint');
    expect(filterName('d1.ess.barracudanetworks.com')).toBe('Barracuda');
    expect(filterName('mx1.inkyphishfence.com')).toBe('INKY');
    expect(filterName('mx-01-us-west-2.prod.hydra.sophos.com')).toBe('Sophos');
    expect(filterName('mx1.iphmx.com')).toBe('Cisco Secure Email');
    expect(filterName('in.tmes.trendmicro.com')).toBe('Trend Micro');
    expect(filterName('mx-gate.hornetsecurity.com')).toBe('Hornetsecurity');
    expect(filterName('inbound.arsmtp.com')).toBe('AppRiver / Zix');
    expect(filterName('cluster1.eu.messagelabs.com')).toBe('Symantec / Broadcom');
    expect(filterName('cust-1.in.mailcontrol.com')).toBe('Forcepoint');
    expect(filterName('mx.spamtitan.com')).toBe('SpamTitan');
    expect(filterName('mx.mailprotector.net')).toBe('Mailprotector');
    expect(filterName('notmimecast.com')).toBeUndefined();
    expect(filterName('example-com.mail.protection.outlook.com')).toBeUndefined();
  });

  it('OK when all MX are Exchange Online (either style)', () => {
    const mx = classifyMx([parseMx(M365_MX)!]);
    expect(mx.platform).toBe('m365');
    expect(gradeMx(D, 'NOERROR', mx).status).toBe('ok');
    const dane = classifyMx([parseMx('0 example-com.o-v1.mx.microsoft.')!]);
    expect(gradeMx(D, 'NOERROR', dane).status).toBe('ok');
  });

  it('Warn on mixed Exchange Online and legacy MX', () => {
    const mx = classifyMx([parseMx(M365_MX)!, parseMx('10 mail.example.com.')!]);
    const c = gradeMx(D, 'NOERROR', mx);
    expect(c.status).toBe('warn');
    expect(c.summary).toContain('mail.example.com');
  });

  it('Warn and names a filter in front', () => {
    const mx = classifyMx([
      parseMx('10 us-smtp-inbound-2.mimecast.com.')!,
      parseMx('10 us-smtp-inbound-1.mimecast.com.')!,
    ]);
    expect(mx).toMatchObject({ platform: 'filter', filter: 'Mimecast' });
    const c = gradeMx(D, 'NOERROR', mx);
    expect(c.status).toBe('warn');
    expect(c.summary).toContain('Mimecast');
    expect(c.values.map((v) => v[1])).toEqual([
      'us-smtp-inbound-2.mimecast.com',
      'us-smtp-inbound-1.mimecast.com',
    ]);
  });

  it('Google Workspace is Info (not on M365)', () => {
    const mx = classifyMx([parseMx('1 smtp.google.com.')!]);
    expect(mx.platform).toBe('google');
    const c = gradeMx(D, 'NOERROR', mx);
    expect(c.status).toBe('info');
    expect(c.summary).toContain('Google Workspace');
    expect(classifyMx([parseMx('5 alt1.aspmx.l.google.com.')!]).platform).toBe('google');
  });

  it('Warn for other hosts, Fail for none, null MX and NXDOMAIN', () => {
    expect(gradeMx(D, 'NOERROR', classifyMx([parseMx('10 mail.example.net.')!])).status).toBe(
      'warn',
    );
    const none = gradeMx(D, 'NOERROR', classifyMx([]));
    expect(none.status).toBe('fail');
    expect(none.fix).toContain('example-com.mail.protection.outlook.com');
    expect(gradeMx(D, 'NOERROR', classifyMx([parseMx('0 .')!])).summary).toContain('Null MX');
    expect(gradeMx(D, 'NXDOMAIN', classifyMx([])).summary).toContain("doesn't exist");
  });
});

describe('parseSpf', () => {
  it('reads qualifiers, mechanisms and modifiers', () => {
    const p = parseSpf(
      'v=spf1 ip4:192.0.2.0/24 a mx:mail.example.com/24 include:Spf.Protection.Outlook.com ~all exp=x.example.com',
    );
    expect(
      p.terms.map((t) => `${t.qualifier}${t.mechanism}${t.value ? `:${t.value}` : ''}`),
    ).toEqual([
      '+ip4:192.0.2.0/24',
      '+a',
      '+mx:mail.example.com/24',
      '+include:spf.protection.outlook.com',
      '~all',
    ]);
    expect(p.all).toBe('~');
    expect(p.redirect).toBeUndefined();
  });
  it('reads redirect and unknown terms', () => {
    const p = parseSpf('v=spf1 redirect=_spf.example.com bogus');
    expect(p.redirect).toBe('_spf.example.com');
    expect(p.unknown).toEqual(['bogus']);
    expect(p.all).toBeUndefined();
  });
  it('a/24 has no value', () => {
    expect(parseSpf('v=spf1 a/24 -all').terms[0]).toEqual({
      qualifier: '+',
      mechanism: 'a',
      value: undefined,
    });
  });
});

describe('countSpfLookups', () => {
  it('counts a simple M365 record', async () => {
    const r = zone({
      [D]: ['v=spf1 include:spf.protection.outlook.com -all'],
      'spf.protection.outlook.com': [
        'v=spf1 ip4:192.0.2.0/24 ip6:2001:db8::/32 include:spfd.protection.outlook.com -all',
      ],
      'spfd.protection.outlook.com': ['v=spf1 ip4:198.51.100.0/24 -all'],
    });
    const c = await countSpfLookups(D, r);
    expect(c.total).toBe(2);
    expect(c.voids).toBe(0);
    expect(c.errors).toEqual([]);
    expect(c.domains).toContain('spfd.protection.outlook.com');
    expect(c.tree.children[0]!.children[0]!.domain).toBe('spfd.protection.outlook.com');
  });

  it('counts nested includes, a, mx, ptr, exists', async () => {
    const r = zone({
      [D]: ['v=spf1 a mx include:one.example.net exists:%{i}.x.example.net ~all'],
      'one.example.net': ['v=spf1 include:two.example.net ptr -all'],
      'two.example.net': ['v=spf1 a:host.example.net mx -all'],
    });
    const c = await countSpfLookups(D, r);
    // root: a, mx, include, exists = 4; one: include, ptr = 2; two: a, mx = 2
    expect(c.total).toBe(8);
    expect(c.ptr).toBe(true);
  });

  it('follows redirect and counts it', async () => {
    const r = zone({
      [D]: ['v=spf1 redirect=_spf.example.com'],
      '_spf.example.com': ['v=spf1 include:spf.protection.outlook.com -all'],
      'spf.protection.outlook.com': ['v=spf1 ip4:192.0.2.0/24 -all'],
    });
    const c = await countSpfLookups(D, r);
    expect(c.total).toBe(2);
    expect(effectiveAll(c.tree)).toEqual({ all: '-', via: '_spf.example.com' });
  });

  it('ignores redirect when the record has all', async () => {
    const r = zone({ [D]: ['v=spf1 -all redirect=_spf.example.com'] });
    const c = await countSpfLookups(D, r);
    expect(c.total).toBe(0);
    expect(r.calls).toEqual([D]);
  });

  it('detects loops', async () => {
    const r = zone({
      [D]: ['v=spf1 include:a.example.net -all'],
      'a.example.net': ['v=spf1 include:b.example.net -all'],
      'b.example.net': ['v=spf1 include:a.example.net -all'],
    });
    const c = await countSpfLookups(D, r);
    expect(c.loops).toEqual(['a.example.net → b.example.net → a.example.net']);
    expect(c.total).toBe(3);
  });

  it('detects self-include', async () => {
    const r = zone({ [D]: [`v=spf1 include:${D} -all`] });
    const c = await countSpfLookups(D, r);
    expect(c.loops).toEqual([`${D} → ${D}`]);
  });

  it('counts void lookups (include with no SPF)', async () => {
    const r = zone({
      [D]: ['v=spf1 include:gone.example.net include:nospf.example.net -all'],
      'nospf.example.net': ['some other txt'],
    });
    const c = await countSpfLookups(D, r);
    expect(c.voids).toBe(2);
    expect(c.errors).toHaveLength(2);
    expect(c.errors[0]).toContain('include:gone.example.net has no SPF record');
  });

  it('records resolver failures without throwing', async () => {
    const r = zone({ [D]: ['v=spf1 include:flaky.example.net -all'] }, ['flaky.example.net']);
    const c = await countSpfLookups(D, r);
    expect(c.errors[0]).toContain("Couldn't look up flaky.example.net");
    expect(c.total).toBe(1);
  });

  it('goes over 10 and keeps counting', async () => {
    const recs: Record<string, string[]> = {
      [D]: [
        `v=spf1 ${Array.from({ length: 6 }, (_, i) => `include:s${i}.example.net`).join(' ')} -all`,
      ],
    };
    for (let i = 0; i < 6; i++) recs[`s${i}.example.net`] = ['v=spf1 a mx -all'];
    const c = await countSpfLookups(D, zone(recs));
    expect(c.total).toBe(18);
  });

  it('counts the same include twice but fetches it once', async () => {
    const r = zone({
      [D]: ['v=spf1 include:a.example.net include:b.example.net -all'],
      'a.example.net': ['v=spf1 include:c.example.net -all'],
      'b.example.net': ['v=spf1 include:c.example.net -all'],
      'c.example.net': ['v=spf1 a -all'],
    });
    const c = await countSpfLookups(D, r);
    expect(c.total).toBe(6);
    expect(r.calls.filter((n) => n === 'c.example.net')).toHaveLength(1);
  });

  it('caps depth', async () => {
    const recs: Record<string, string[]> = { [D]: ['v=spf1 include:d0.example.net -all'] };
    for (let i = 0; i < 15; i++)
      recs[`d${i}.example.net`] = [`v=spf1 include:d${i + 1}.example.net -all`];
    const c = await countSpfLookups(D, zone(recs));
    expect(c.truncated).toBe(true);
    expect(c.total).toBe(10);
  });

  it('does not follow macro includes', async () => {
    const r = zone({ [D]: ['v=spf1 include:%{d}.spf.example.net -all'] });
    const c = await countSpfLookups(D, r);
    expect(c.total).toBe(1);
    expect(c.macros).toEqual(['include:%{d}.spf.example.net']);
  });
});

describe('gradeSpf', () => {
  const m365 = 'v=spf1 include:spf.protection.outlook.com -all';
  const ok = async (rec: string, extra: Record<string, string[]> = {}) => {
    const r = zone({
      [D]: [rec],
      'spf.protection.outlook.com': ['v=spf1 ip4:192.0.2.0/24 -all'],
      ...extra,
    });
    return gradeSpf([rec, 'MS=ms12345'], await countSpfLookups(D, r), 'm365');
  };

  it('all OK for a standard M365 record', async () => {
    const cs = await ok(m365);
    expect(cs.map((c) => [c.id, c.status])).toEqual([
      ['spf-record', 'ok'],
      ['spf-include', 'ok'],
      ['spf-lookups', 'ok'],
      ['spf-all', 'ok'],
    ]);
    expect(cs[0]!.values).toEqual([['TXT', m365]]);
    expect(cs[2]!.summary).toBe('1 of 10 lookups');
  });

  it('Fail when missing or duplicated', () => {
    expect(gradeSpf(['MS=x'], null, 'm365')[0]!).toMatchObject({ status: 'fail' });
    expect(gradeSpf([], null, 'google')[0]!.fix).toContain('_spf.google.com');
    const dup = gradeSpf([m365, 'v=spf1 -all'], null, 'm365');
    expect(dup).toHaveLength(1);
    expect(dup[0]!.summary).toContain('2 SPF records');
  });

  it('missing Microsoft include: Fail on M365, Warn behind a filter, Info elsewhere', () => {
    const rec = 'v=spf1 ip4:192.0.2.1 -all';
    expect(statusOf(gradeSpf([rec], null, 'm365'), 'spf-include')).toBe('fail');
    expect(statusOf(gradeSpf([rec], null, 'filter'), 'spf-include')).toBe('warn');
    expect(statusOf(gradeSpf([rec], null, 'other'), 'spf-include')).toBe('info');
  });

  it('Google platform looks for _spf.google.com', () => {
    const cs = gradeSpf(['v=spf1 include:_spf.google.com ~all'], null, 'google');
    expect(cs.find((c) => c.id === 'spf-include')).toMatchObject({
      status: 'ok',
      title: 'Includes Google Workspace',
    });
  });

  it('finds Microsoft through a nested include', async () => {
    const cs = await ok('v=spf1 include:_spf.example.com -all', {
      '_spf.example.com': ['v=spf1 include:spf.protection.outlook.com -all'],
    });
    expect(cs.find((c) => c.id === 'spf-include')!.summary).toContain('nested');
  });

  it('grades the all qualifier', () => {
    const all = (rec: string) => statusOf(gradeSpf([rec], null, 'm365'), 'spf-all');
    expect(all('v=spf1 include:spf.protection.outlook.com -all')).toBe('ok');
    expect(all('v=spf1 include:spf.protection.outlook.com ~all')).toBe('ok');
    expect(all('v=spf1 include:spf.protection.outlook.com ?all')).toBe('warn');
    expect(all('v=spf1 include:spf.protection.outlook.com +all')).toBe('fail');
    expect(all('v=spf1 include:spf.protection.outlook.com all')).toBe('fail');
    expect(all('v=spf1 include:spf.protection.outlook.com')).toBe('warn');
  });

  it('Fail over 10 lookups', async () => {
    const rec = `v=spf1 include:spf.protection.outlook.com ${Array.from({ length: 10 }, (_, i) => `a:h${i}.example.com`).join(' ')} -all`;
    const cs = await ok(rec);
    const c = cs.find((x) => x.id === 'spf-lookups')!;
    expect(c.status).toBe('fail');
    expect(c.summary).toContain('11 of 10');
  });

  it('Fail on loops and void includes; flags ptr', async () => {
    const cs = await ok(
      'v=spf1 include:spf.protection.outlook.com include:loop.example.net include:gone.example.net ptr -all',
      {
        'loop.example.net': ['v=spf1 include:loop.example.net -all'],
      },
    );
    expect(statusOf(cs, 'spf-lookups')).toBe('fail');
    expect(statusOf(cs, 'spf-errors')).toBe('fail');
    expect(statusOf(cs, 'spf-ptr')).toBe('warn');
  });

  it('follows redirect for the all qualifier', async () => {
    const cs = await ok('v=spf1 redirect=_spf.example.com', {
      '_spf.example.com': ['v=spf1 include:spf.protection.outlook.com ?all'],
    });
    const c = cs.find((x) => x.id === 'spf-all')!;
    expect(c.status).toBe('warn');
    expect(c.summary).toContain('via redirect=_spf.example.com');
    // Microsoft include is nested behind the redirect.
    expect(statusOf(cs, 'spf-include')).toBe('ok');
  });
});

describe('DMARC', () => {
  it('parses tags', () => {
    expect(parseDmarc('v=DMARC1; p=reject; rua=mailto:a@example.com; pct=50;')).toEqual({
      v: 'DMARC1',
      p: 'reject',
      rua: 'mailto:a@example.com',
      pct: '50',
    });
  });
  it('Fail when missing or duplicated', () => {
    expect(gradeDmarc(D, [])[0]!.status).toBe('fail');
    expect(gradeDmarc(D, ['v=DMARC1; p=none', 'v=DMARC1; p=reject'])[0]!.summary).toContain(
      '2 DMARC',
    );
  });
  it('grades policy, rua, pct and shows sp', () => {
    const none = gradeDmarc(D, ['v=DMARC1; p=none']);
    expect(statusOf(none, 'dmarc-policy')).toBe('warn');
    expect(statusOf(none, 'dmarc-rua')).toBe('warn');
    expect(none.find((c) => c.id === 'dmarc-sp')!.summary).toContain('p=none');

    const good = gradeDmarc(D, ['v=DMARC1; p=quarantine; sp=reject; rua=mailto:d@example.com']);
    expect(statusOf(good, 'dmarc-policy')).toBe('ok');
    expect(statusOf(good, 'dmarc-rua')).toBe('ok');
    expect(good.find((c) => c.id === 'dmarc-rua')!.values).toEqual([
      ['rua', 'mailto:d@example.com'],
    ]);
    expect(good.find((c) => c.id === 'dmarc-sp')).toMatchObject({
      status: 'info',
      summary: 'sp=reject',
    });
    expect(good.find((c) => c.id === 'dmarc-pct')).toBeUndefined();

    expect(statusOf(gradeDmarc(D, ['v=DMARC1; p=reject; pct=25']), 'dmarc-pct')).toBe('warn');
    expect(statusOf(gradeDmarc(D, ['v=DMARC1; p=reject; pct=100']), 'dmarc-pct')).toBeUndefined();
    expect(statusOf(gradeDmarc(D, ['v=DMARC1; rua=mailto:x@example.com']), 'dmarc-policy')).toBe(
      'fail',
    );
    expect(statusOf(gradeDmarc(D, ['v=DMARC1; p=bogus']), 'dmarc-policy')).toBe('fail');
  });
  it('ignores non-DMARC TXT', () => {
    expect(gradeDmarc(D, ['some verification string'])[0]!.status).toBe('fail');
  });
});

describe('DKIM', () => {
  const old = 'selector1-example-com._domainkey.contoso.onmicrosoft.com.';
  const neu = 'selector2-example-com._domainkey.contoso.n-v1.dkim.mail.microsoft.';
  it('parses both target styles', () => {
    expect(parseDkimTarget(old)).toEqual({
      selector: 'selector1',
      domainPart: 'example-com',
      tenant: 'contoso',
      style: 'onmicrosoft',
    });
    expect(parseDkimTarget(neu)).toMatchObject({
      selector: 'selector2',
      style: 'dkim.mail.microsoft',
    });
    expect(parseDkimTarget('selector1.example.net')).toBeNull();
  });
  it('OK for Microsoft targets', () => {
    expect(gradeDkim('selector1', D, [old], 'm365').status).toBe('ok');
    expect(gradeDkim('selector2', D, [neu], 'm365')).toMatchObject({
      status: 'ok',
      values: [['CNAME', 'selector2-example-com._domainkey.contoso.n-v1.dkim.mail.microsoft']],
    });
  });
  it('Warn for wrong selector, wrong domain or non-Microsoft target', () => {
    expect(gradeDkim('selector2', D, [old], 'm365').status).toBe('warn');
    expect(
      gradeDkim('selector1', D, ['selector1-other-com._domainkey.contoso.onmicrosoft.com'], 'm365')
        .status,
    ).toBe('warn');
    expect(gradeDkim('selector1', D, ['dkim.example.net'], 'm365').status).toBe('warn');
  });
  it('missing: Fail on M365, Info for Google', () => {
    expect(gradeDkim('selector1', D, [], 'm365').status).toBe('fail');
    expect(gradeDkim('selector1', D, [], 'filter').status).toBe('fail');
    expect(gradeDkim('selector1', D, [], 'google').status).toBe('info');
  });
});

describe('Microsoft 365 CNAMEs', () => {
  const [auto, reg, enr] = CNAME_SPECS as [
    (typeof CNAME_SPECS)[0],
    (typeof CNAME_SPECS)[0],
    (typeof CNAME_SPECS)[0],
  ];
  it('autodiscover', () => {
    expect(gradeCname(auto, D, ['autodiscover.outlook.com.'], 'm365').status).toBe('ok');
    expect(gradeCname(auto, D, ['mail.example.com.'], 'm365').status).toBe('warn');
    expect(gradeCname(auto, D, [], 'm365').status).toBe('fail');
    expect(gradeCname(auto, D, [], 'google').status).toBe('info');
  });
  it('enterpriseregistration / enterpriseenrollment are Info when missing', () => {
    expect(gradeCname(reg, D, [], 'm365').status).toBe('info');
    expect(gradeCname(enr, D, [], 'm365').status).toBe('info');
    expect(gradeCname(reg, D, ['enterpriseregistration.windows.net.'], 'm365').status).toBe('ok');
    expect(gradeCname(enr, D, ['EnterpriseEnrollment.manage.microsoft.com.'], 'm365').status).toBe(
      'ok',
    );
    expect(gradeCname(enr, D, ['enrol.example.net'], 'm365').status).toBe('warn');
  });
});

describe('gradeAll and summary', () => {
  const healthy: MailAnswers = {
    mxRcode: 'NOERROR',
    mx: [M365_MX],
    rootTxt: ['v=spf1 include:spf.protection.outlook.com -all'],
    dmarcTxt: ['v=DMARC1; p=reject; rua=mailto:r@example.com'],
    selector1: ['selector1-example-com._domainkey.contoso.onmicrosoft.com.'],
    selector2: ['selector2-example-com._domainkey.contoso.onmicrosoft.com.'],
    cnames: {
      autodiscover: ['autodiscover.outlook.com.'],
      enterpriseregistration: ['enterpriseregistration.windows.net.'],
      enterpriseenrollment: ['enterpriseenrollment.manage.microsoft.com.'],
    },
  };

  it('a healthy M365 domain', () => {
    const cs = gradeAll(D, healthy, null);
    expect(worst(cs)).toBe('ok');
    expect(summaryLine(cs)).toBe('12 OK · 1 Info');
  });

  it('a neglected domain', () => {
    const cs = gradeAll(
      D,
      { ...healthy, rootTxt: [], dmarcTxt: ['v=DMARC1; p=none'], selector1: [], cnames: {} },
      null,
    );
    expect(summaryLine(cs)).toBe('3 Fail · 2 Warn · 3 OK · 3 Info');
    expect(worst(cs)).toBe('fail');
  });

  it('stops after MX when the domain does not exist', () => {
    const cs = gradeAll(D, { ...healthy, mxRcode: 'NXDOMAIN', mx: [] }, null);
    expect(cs).toHaveLength(1);
    expect(summaryLine(cs)).toBe('1 Fail');
  });

  it('exports rows with status, fix and values', () => {
    const rows = exportRows(gradeDmarc(D, ['v=DMARC1; p=none']));
    expect(rows[0]).toEqual(['DMARC DMARC record', 'OK: Published at _dmarc.example.com.']);
    expect(rows[1]).toEqual(['  TXT', 'v=DMARC1; p=none']);
    expect(rows[2]![1]).toMatch(/^WARN: p=none.*Fix: /);
  });
});
