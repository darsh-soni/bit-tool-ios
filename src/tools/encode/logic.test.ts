import { describe, expect, it } from 'vitest';
import {
  base64Decode,
  base64Encode,
  base64ToBytes,
  bytesToBase64,
  decodeJwt,
  guessMode,
  hexDecode,
  hexEncode,
  hexToBytes,
  htmlDecode,
  htmlEncode,
  run,
  urlDecode,
  urlEncode,
  type Direction,
  type Mode,
  type Result,
} from './logic';

const SAMPLES = [
  '',
  'a',
  'ab',
  'abc',
  'Hello, world!',
  'Ünïcödé façade — naïve café',
  'Emoji: 🙂👍🏽🇨🇦 👨‍👩‍👧‍👦',
  '日本語のテキスト',
  'Русский текст',
  'עברית ועربية',
  'हिन्दी',
  '한국어',
  'Tab\tnewline\nCR\r\nnull\u0000end',
  '<script>alert("x & y\'s")</script>',
  'a+b=c&d=e/f?g#h %20 100%',
  '\u{10FFFF}\u{1F600} ',
  'x'.repeat(100_000),
];

const text = (r: Result) => {
  if (!r.ok) throw new Error(r.error);
  return r.text;
};

describe('round trips (every mode, every sample)', () => {
  for (const s of SAMPLES) {
    const label = JSON.stringify(s.slice(0, 24));
    it(`base64 ${label}`, () => {
      expect(text(base64Decode(text(base64Encode(s))))).toBe(s);
      expect(text(base64Decode(text(base64Encode(s, true))))).toBe(s);
    });
    it(`url ${label}`, () => {
      expect(text(urlDecode(text(urlEncode(s))))).toBe(s);
      expect(text(urlDecode(text(urlEncode(s, true)), true))).toBe(s);
    });
    it(`html ${label}`, () => {
      expect(text(htmlDecode(text(htmlEncode(s))))).toBe(s);
    });
    it(`hex ${label}`, () => {
      expect(text(hexDecode(text(hexEncode(s))))).toBe(s);
      expect(text(hexDecode(text(hexEncode(s, ' '))))).toBe(s);
    });
  }

  it('all byte values survive Base64 and hex', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect([...base64ToBytes(bytesToBase64(bytes))!]).toEqual([...bytes]);
    expect([...base64ToBytes(bytesToBase64(bytes, true))!]).toEqual([...bytes]);
  });
});

describe('Base64', () => {
  it('matches known vectors (RFC 4648)', () => {
    const v: [string, string][] = [
      ['', ''],
      ['f', 'Zg=='],
      ['fo', 'Zm8='],
      ['foo', 'Zm9v'],
      ['foob', 'Zm9vYg=='],
      ['fooba', 'Zm9vYmE='],
      ['foobar', 'Zm9vYmFy'],
    ];
    for (const [p, e] of v) {
      expect(text(base64Encode(p))).toBe(e);
      expect(text(base64Decode(e))).toBe(p);
    }
  });

  it('is UTF-8 safe', () => {
    expect(text(base64Encode('é'))).toBe('w6k=');
    expect(text(base64Encode('🙂'))).toBe('8J+Zgg==');
    expect(text(base64Decode('8J+Zgg=='))).toBe('🙂');
  });

  it('Base64url output and input', () => {
    // 0xfb 0xff → "+/8=" standard, "-_8" url-safe.
    const bytes = new Uint8Array([0xfb, 0xff]);
    expect(bytesToBase64(bytes)).toBe('+/8=');
    expect(bytesToBase64(bytes, true)).toBe('-_8');
    expect([...base64ToBytes('-_8')!]).toEqual([0xfb, 0xff]);
    expect(text(base64Encode('??>', true))).toBe('Pz8-');
    expect(text(base64Decode('Pz8-'))).toBe('??>');
  });

  it('accepts missing padding and whitespace / line wraps', () => {
    expect(text(base64Decode('Zm9vYg'))).toBe('foob');
    expect(text(base64Decode('Zm9v\nYmFy\n'))).toBe('foobar');
    expect(text(base64Decode('  Zm9v YmE= '))).toBe('fooba');
  });

  it('rejects bad Base64 with a clear error', () => {
    for (const bad of ['Zm9v!', 'Z', 'Zm9vY', 'Zm=9v', 'Zm9v===', '+-ab', 'Zg=', 'Zg===']) {
      const r = base64Decode(bad);
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/Base64/);
    }
  });

  it('flags non-UTF-8 payloads and shows hex', () => {
    const r = base64Decode(bytesToBase64(new Uint8Array([0xff, 0xfe, 0x00])));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/UTF-8.*ff fe 00/);
  });

  it('flags lone surrogates on encode', () => {
    expect(base64Encode('a\uD800b').ok).toBe(false);
    expect(hexEncode('\uDC00').ok).toBe(false);
  });
});

describe('URL', () => {
  it('component vs full URL', () => {
    const u = 'https://example.com/a b?x=1&y=ä#top';
    expect(text(urlEncode(u))).toBe('https%3A%2F%2Fexample.com%2Fa%20b%3Fx%3D1%26y%3D%C3%A4%23top');
    expect(text(urlEncode(u, true))).toBe('https://example.com/a%20b?x=1&y=%C3%A4#top');
  });

  it('decodes + as space in component mode only', () => {
    expect(text(urlDecode('a+b%2Bc'))).toBe('a b+c');
    expect(text(urlDecode('a+b', true))).toBe('a+b');
  });

  it('full-URL decode keeps reserved escapes', () => {
    expect(text(urlDecode('a%2Fb%20c', true))).toBe('a%2Fb c');
  });

  it('rejects malformed escapes', () => {
    for (const bad of ['%', '%zz', '%E0%A4%A', '%C3']) {
      const r = urlDecode(bad);
      expect(r.ok, bad).toBe(false);
    }
    expect(urlEncode('\uD800').ok).toBe(false);
  });
});

describe('HTML entities', () => {
  it('encodes the five specials', () => {
    expect(text(htmlEncode(`<a href="x">Tom & Jerry's</a>`))).toBe(
      '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;',
    );
  });

  it('decodes named, decimal and hex entities', () => {
    expect(text(htmlDecode('&lt;b&gt; &amp;amp; &copy; &hellip; &nbsp;'))).toBe('<b> &amp; © …  ');
    expect(text(htmlDecode('&#65;&#x42;&#X43; &#128512; &#x1F600;'))).toBe('ABC 😀 😀');
    expect(text(htmlDecode('&apos;&quot;&#39;'))).toBe(`'"'`);
  });

  it('leaves unknown names and bare ampersands alone; replaces invalid code points', () => {
    expect(text(htmlDecode('&unknown; AT&T &amp'))).toBe('&unknown; AT&T &amp');
    expect(text(htmlDecode('&#0; &#xD800; &#x110000;'))).toBe('� � �');
  });
});

describe('Hex', () => {
  it('encodes UTF-8 bytes', () => {
    expect(text(hexEncode('Hi é'))).toBe('486920c3a9');
    expect(text(hexEncode('Hi', ' '))).toBe('48 69');
  });

  it('accepts spaces, colons, dashes and 0x', () => {
    for (const s of [
      '4869',
      '48 69',
      '48:69',
      '48-69',
      '0x48 0x69',
      '0x4869',
      '0X48,0X69',
      ' 48 69 ',
    ])
      expect(text(hexDecode(s)), s).toBe('Hi');
    expect([...hexToBytes('DE:AD:be:ef')!]).toEqual([0xde, 0xad, 0xbe, 0xef]);
  });

  it('rejects odd length and non-hex', () => {
    expect(hexDecode('486').ok).toBe(false);
    expect(hexDecode('4g').ok).toBe(false);
    const r = hexDecode('c3');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/UTF-8/);
  });
});

// Header {"alg":"HS256","typ":"JWT"}, payload {"sub":"1234567890","name":"Test User","iat":1516239022}
const JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IlRlc3QgVXNlciIsImlhdCI6MTUxNjIzOTAyMn0.c2lnbmF0dXJl';

describe('JWT', () => {
  it('decodes header and payload as Base64url JSON', () => {
    const r = decodeJwt(JWT);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(JSON.parse(r.parts.header)).toEqual({ alg: 'HS256', typ: 'JWT' });
      expect(JSON.parse(r.parts.payload)).toMatchObject({ sub: '1234567890', name: 'Test User' });
      expect(r.parts.signature).toBe('c2lnbmF0dXJl');
    }
    expect(decodeJwt(`Bearer ${JWT}`).ok).toBe(true);
  });

  it('rejects non-JWTs', () => {
    expect(decodeJwt('abc').ok).toBe(false);
    expect(decodeJwt('Zm9v.Zm9v.x').ok).toBe(false); // not JSON
  });

  it('cannot encode', () => {
    expect(run('jwt', 'encode', 'x', { urlSafe: false, fullUrl: false }).ok).toBe(false);
  });
});

describe('run dispatch', () => {
  it('routes every mode and direction', () => {
    const f = { urlSafe: false, fullUrl: false };
    const cases: [Mode, Direction, string, string][] = [
      ['base64', 'encode', 'foo', 'Zm9v'],
      ['base64', 'decode', 'Zm9v', 'foo'],
      ['url', 'encode', 'a b', 'a%20b'],
      ['url', 'decode', 'a%20b', 'a b'],
      ['html', 'encode', '<', '&lt;'],
      ['html', 'decode', '&lt;', '<'],
      ['hex', 'encode', 'A', '41'],
      ['hex', 'decode', '41', 'A'],
    ];
    for (const [m, d, i, o] of cases) expect(text(run(m, d, i, f))).toBe(o);
    expect(text(run('jwt', 'decode', JWT, f))).toContain('"alg": "HS256"');
  });
});

describe('guessMode (Paste & detect)', () => {
  it('picks decode and the right mode', () => {
    expect(guessMode('SGVsbG8gd29ybGQh')).toEqual({ mode: 'base64', dir: 'decode' });
    expect(guessMode('hello%20world%21')).toEqual({ mode: 'url', dir: 'decode' });
    expect(guessMode(JWT)).toEqual({ mode: 'jwt', dir: 'decode' });
    expect(guessMode('plain words')).toBeNull();
  });
});
