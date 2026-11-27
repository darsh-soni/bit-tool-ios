import { describe, expect, it, vi } from 'vitest';
import { RR_TYPES, type DohResult, type RRType } from '../../lib/doh';
import { summaryLine } from '../mail/logic';
import {
  dnsSummary,
  firstFound,
  mailChecks,
  memoQuery,
  overviewDomain,
  shortList,
  toolLinks,
  topIssue,
  valuesOf,
  type Query,
} from './logic';

const D = 'example.com';

/** Fixture zone: "name|TYPE" → record data. Unknown names answer NOERROR with no records. */
function zone(records: Record<string, string[]>, rcode = 'NOERROR'): Query {
  return async (name, type) => {
    const data = records[`${name}|${type}`] ?? [];
    return {
      status: rcode === 'NOERROR' ? 0 : 3,
      rcode,
      answers: data.map((d) => ({
        name,
        type: RR_TYPES[type],
        typeName: type,
        ttl: 300,
        data: d,
      })),
      authority: [],
    } satisfies DohResult;
  };
}

const HEALTHY: Record<string, string[]> = {
  [`${D}|A`]: ['192.0.2.10', '192.0.2.11', '192.0.2.12'],
  [`${D}|AAAA`]: ['2001:db8::10'],
  [`${D}|MX`]: ['10 b.example.net.', '0 example-com.mail.protection.outlook.com.'],
  [`${D}|NS`]: ['NS2.example.net.', 'ns1.example.net.'],
  [`${D}|TXT`]: ['"v=spf1 include:spf.protection.outlook.com -all"', '"MS=ms12345"'],
  [`spf.protection.outlook.com|TXT`]: ['"v=spf1 ip4:192.0.2.0/24 -all"'],
  [`_dmarc.${D}|TXT`]: ['"v=DMARC1; p=reject; rua=mailto:dmarc@example.com"'],
  [`selector1._domainkey.${D}|CNAME`]: [
    'selector1-example-com._domainkey.example.onmicrosoft.com.',
  ],
  [`selector2._domainkey.${D}|CNAME`]: [
    'selector2-example-com._domainkey.example.onmicrosoft.com.',
  ],
  [`autodiscover.${D}|CNAME`]: ['autodiscover.outlook.com.'],
};

describe('overviewDomain', () => {
  it('accepts domains and emails', () => {
    expect(overviewDomain(' Example.COM ')).toBe('example.com');
    expect(overviewDomain('someone@example.org')).toBe('example.org');
    expect(overviewDomain('nope')).toBeNull();
    expect(overviewDomain('')).toBeNull();
  });
});

describe('memoQuery', () => {
  it('runs each name/type once', async () => {
    const inner = vi.fn(zone(HEALTHY));
    const q = memoQuery(inner);
    await Promise.all([q(D, 'MX'), q('EXAMPLE.com', 'MX'), q(D, 'TXT')]);
    expect(inner).toHaveBeenCalledTimes(2);
  });
});

describe('dnsSummary', () => {
  it('collects key records, MX sorted, NS lower-case', async () => {
    const s = await dnsSummary(D, zone(HEALTHY));
    expect(s.rcode).toBe('NOERROR');
    expect(s.a).toHaveLength(3);
    expect(s.aaaa).toEqual(['2001:db8::10']);
    expect(s.mx).toEqual(['0 example-com.mail.protection.outlook.com', '10 b.example.net']);
    expect(s.ns).toEqual(['ns1.example.net', 'ns2.example.net']);
    expect(s.txt).toEqual(['v=spf1 include:spf.protection.outlook.com -all', 'MS=ms12345']);
  });
  it('NXDOMAIN', async () => {
    const s = await dnsSummary(D, zone({}, 'NXDOMAIN'));
    expect(s.rcode).toBe('NXDOMAIN');
    expect(s.a).toEqual([]);
  });
  it('valuesOf ignores CNAMEs in an A answer', () => {
    const r: DohResult = {
      status: 0,
      rcode: 'NOERROR',
      authority: [],
      answers: [
        { name: 'www.example.com', type: 5, typeName: 'CNAME', ttl: 60, data: 'example.com.' },
        { name: 'example.com', type: 1, typeName: 'A', ttl: 60, data: '192.0.2.1' },
      ],
    };
    expect(valuesOf(r, 'A' as RRType)).toEqual(['192.0.2.1']);
  });
});

describe('mailChecks', () => {
  it('grades a healthy Microsoft 365 domain with the mail graders', async () => {
    const m365 = { ...HEALTHY, [`${D}|MX`]: ['0 example-com.mail.protection.outlook.com.'] };
    const checks = await mailChecks(D, memoQuery(zone(m365)));
    expect(checks.length).toBeGreaterThan(5);
    expect(checks.find((c) => c.group === 'MX')?.status).toBe('ok');
    expect(checks.filter((c) => c.status === 'fail')).toEqual([]);
    expect(summaryLine(checks)).toMatch(/OK/);
  });
  it('flags missing SPF and DMARC as the top issue', async () => {
    const bare = { ...HEALTHY, [`${D}|TXT`]: [], [`_dmarc.${D}|TXT`]: [] };
    const checks = await mailChecks(D, zone(bare));
    const top = topIssue(checks);
    expect(top?.status).toBe('fail');
    expect(['SPF', 'DMARC']).toContain(top?.group);
  });
  it('topIssue falls back to Warn, then none', () => {
    const c = (status: 'ok' | 'warn' | 'fail') => ({
      id: status,
      group: 'MX' as const,
      title: status,
      status,
      summary: '',
      values: [],
    });
    expect(topIssue([c('ok'), c('warn')])?.id).toBe('warn');
    expect(topIssue([c('warn'), c('fail')])?.id).toBe('fail');
    expect(topIssue([c('ok')])).toBeUndefined();
  });
});

describe('firstFound', () => {
  const nf = (e: unknown) => e instanceof Error && e.message === '404';
  it('skips not-found candidates', async () => {
    const fn = async (c: string) => {
      if (c !== 'example.com') throw new Error('404');
      return 'reg';
    };
    expect(await firstFound(['www.example.com', 'example.com'], fn, nf)).toEqual({
      name: 'example.com',
      data: 'reg',
    });
  });
  it('rethrows other errors and the last not-found', async () => {
    await expect(
      firstFound(
        ['a.example'],
        async () => {
          throw new Error('offline');
        },
        nf,
      ),
    ).rejects.toThrow('offline');
    await expect(
      firstFound(
        ['a.example', 'b.example'],
        async () => {
          throw new Error('404');
        },
        nf,
      ),
    ).rejects.toThrow('404');
  });
});

describe('links and display', () => {
  it('prefills each full tool', () => {
    expect(toolLinks('example.com')).toEqual({
      dns: '#/dns?d=example.com&t=ALL',
      mail: '#/mail?d=example.com',
      whois: '#/whois?q=example.com',
      tenant: '#/tenant?d=example.com',
    });
  });
  it('shortList', () => {
    expect(shortList([])).toBe('None');
    expect(shortList(['a', 'b'])).toBe('a, b');
    expect(shortList(['a', 'b', 'c', 'd'])).toBe('a, b +2 more');
  });
});
