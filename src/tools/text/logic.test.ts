import { describe, expect, it } from 'vitest';
import {
  applyLines,
  changedWithContext,
  convertCase,
  counts,
  describeJson,
  diffLines,
  diffText,
  findJsonError,
  fmtBytes,
  formatJson,
  lineCol,
  splitLines,
  words,
} from './logic';

describe('lineCol', () => {
  it('maps offsets', () => {
    expect(lineCol('abc', 0)).toEqual({ line: 1, column: 1 });
    expect(lineCol('abc\ndef', 4)).toEqual({ line: 2, column: 1 });
    expect(lineCol('abc\ndef', 6)).toEqual({ line: 2, column: 3 });
  });
});

describe('findJsonError', () => {
  const at = (s: string) => {
    const e = findJsonError(s);
    return e && [e.line, e.column, e.message];
  };
  it('accepts valid JSON of every kind', () => {
    for (const ok of [
      '{}',
      '[]',
      '0',
      '-0.5e+10',
      '"x"',
      'true',
      'null',
      ' {"a": [1, 2, {"b": null}], "c": "\\u00e9\\n"} ',
      '[1e5, 1E-2, 0.0]',
    ])
      expect(findJsonError(ok)).toBeNull();
  });
  it('agrees with JSON.parse on a set of cases', () => {
    for (const s of [
      '{"a":1,}',
      '[1,2,]',
      "{'a':1}",
      '{a:1}',
      '[01]',
      '[1.]',
      '[.5]',
      '"\\x"',
      '"abc',
      '{"a" 1}',
      '[1 2]',
      'tru',
      '{"a":1}}',
      '',
      '  ',
      '"a\nb"',
      '[-]',
      '{"a":"\\u12"}',
    ]) {
      let parsed = true;
      try {
        JSON.parse(s);
      } catch {
        parsed = false;
      }
      expect(findJsonError(s) === null, s).toBe(parsed);
    }
  });
  it('trailing comma, with line and column', () => {
    expect(at('{\n  "a": 1,\n}')).toEqual([3, 1, 'Trailing comma before “}”']);
    expect(at('[1, 2,]')).toEqual([1, 7, 'Trailing comma before “]”']);
  });
  it('single quotes and unquoted keys', () => {
    expect(at("{'a': 1}")![2]).toBe('Keys need double quotes, not single quotes');
    expect(at("['a']")![2]).toBe('Strings need double quotes, not single quotes');
    expect(at('{a: 1}')![2]).toBe('Expected a "quoted" key, found “a”');
  });
  it('missing comma and colon', () => {
    expect(at('{"a": 1 "b": 2}')).toEqual([1, 9, 'Expected “,” or “}”, found “"”']);
    expect(at('{"a" 1}')).toEqual([1, 6, 'Expected “:” after the key, found “1”']);
    expect(at('[1\n2]')).toEqual([2, 1, 'Expected “,” or “]”, found “2”']);
  });
  it('strings, numbers, trailing junk, empty', () => {
    expect(at('"abc')).toEqual([1, 1, 'Unterminated string']);
    expect(at('"a\nb"')![2]).toMatch(/Line break inside a string/);
    expect(at('"\\q"')![2]).toBe('Bad escape “\\q”');
    expect(at('[012]')![2]).toMatch(/leading zero/);
    expect(at('{} x')).toEqual([1, 4, 'Unexpected “x” after the end of the JSON']);
    expect(at('')![2]).toBe('Empty: no JSON to read');
    expect(at('[1,')![2]).toBe('Unexpected end of text: expected a value');
  });
});

describe('formatJson', () => {
  it('pretty, minify, tab, sort keys', () => {
    const src = '{"b":1,"a":{"d":[3,2],"c":true}}';
    const pretty = formatJson(src);
    expect(pretty.ok && pretty.output).toBe(
      '{\n  "b": 1,\n  "a": {\n    "d": [\n      3,\n      2\n    ],\n    "c": true\n  }\n}',
    );
    const min = formatJson(' {\n "b" : 1 } ', { indent: 0 });
    expect(min.ok && min.output).toBe('{"b":1}');
    const tab = formatJson('[1]', { indent: 'tab' });
    expect(tab.ok && tab.output).toBe('[\n\t1\n]');
    const sorted = formatJson(src, { sortKeys: true, indent: 0 });
    expect(sorted.ok && sorted.output).toBe('{"a":{"c":true,"d":[3,2]},"b":1}');
  });
  it('sorting keeps array order', () => {
    const r = formatJson('[{"z":1,"y":2},{"b":1}]', { sortKeys: true, indent: 0 });
    expect(r.ok && r.output).toBe('[{"y":2,"z":1},{"b":1}]');
  });
  it('errors carry position', () => {
    const r = formatJson('{\n"a": tru\n}');
    expect(r.ok).toBe(false);
    if (!r.ok) expect([r.error.line, r.error.column]).toEqual([2, 6]);
  });
  it('warns about numbers that lose precision, not about strings', () => {
    const r = formatJson('{"id": 12345678901234567890, "s": "12345678901234567890", "x": 1.5}');
    expect(r.ok && r.warnings).toHaveLength(1);
    expect(r.ok && r.warnings[0]).toMatch(/^12345678901234567890 has more digits/);
    const fine = formatJson('[9007199254740991, 0.000001]');
    expect(fine.ok && fine.warnings).toEqual([]);
  });
  it('describeJson', () => {
    expect(describeJson({ a: 1, b: 2 })).toBe('object with 2 keys');
    expect(describeJson([1])).toBe('array of 1 item');
    expect(describeJson(null)).toBe('null');
    expect(describeJson('x')).toBe('string');
  });
});

describe('diffLines', () => {
  const sig = (a: string, b: string, o = {}) =>
    diffLines(a, b, o).ops.map((x) => ({ same: ' ', add: '+', del: '-' })[x.type] + x.text);
  it('identical', () => {
    const d = diffLines('a\nb', 'a\nb');
    expect(d).toMatchObject({ added: 0, removed: 0, same: 2 });
  });
  it('insert, delete, change', () => {
    expect(sig('a\nb\nc', 'a\nx\nb\nc')).toEqual([' a', '+x', ' b', ' c']);
    expect(sig('a\nb\nc', 'a\nc')).toEqual([' a', '-b', ' c']);
    expect(sig('a\nb\nc', 'a\nB\nc')).toEqual([' a', '-b', '+B', ' c']);
  });
  it('empty sides', () => {
    expect(sig('', 'a\nb')).toEqual(['+a', '+b']);
    expect(sig('a', '')).toEqual(['-a']);
    expect(sig('', '')).toEqual([]);
  });
  it('LCS in the middle, removals listed before additions', () => {
    expect(sig('1\na\nb\nc\nd\n2', '1\nb\nx\nd\ny\n2')).toEqual([
      ' 1',
      '-a',
      ' b',
      '-c',
      '+x',
      ' d',
      '+y',
      ' 2',
    ]);
  });
  it('line numbers', () => {
    const d = diffLines('a\nb', 'a\nc\nb');
    expect(d.ops).toEqual([
      { type: 'same', text: 'a', a: 1, b: 1 },
      { type: 'add', text: 'c', b: 2 },
      { type: 'same', text: 'b', a: 2, b: 3 },
    ]);
  });
  it('ignore whitespace and case', () => {
    expect(
      diffLines('a  b\nC', ' a b \nc', { ignoreWhitespace: true, ignoreCase: true }),
    ).toMatchObject({
      added: 0,
      removed: 0,
    });
    expect(diffLines('a  b', 'a b').added).toBe(1);
  });
  it('CRLF vs LF is not a difference', () => {
    expect(diffLines('a\r\nb', 'a\nb').added).toBe(0);
    expect(splitLines('a\r\nb\rc')).toEqual(['a', 'b', 'c']);
  });
  it('refuses huge inputs', () => {
    const a = Array.from({ length: 2500 }, (_, i) => `a${i}`).join('\n');
    const b = Array.from({ length: 2500 }, (_, i) => `b${i}`).join('\n');
    expect(diffLines(a, b).tooLarge).toBe(true);
    // Same huge input with a shared head and tail is cheap.
    expect(diffLines(a, a + '\nz').added).toBe(1);
  });
  it('diffText with markers and context', () => {
    const d = diffLines('1\n2\n3\n4\n5\n6\n7', '1\n2\n3\n4\n5\n6\nX');
    expect(diffText(d.ops)).toBe('  1\n  2\n  3\n  4\n  5\n  6\n- 7\n+ X');
    expect(diffText(d.ops, true)).toBe('  …\n  5\n  6\n- 7\n+ X');
    expect(changedWithContext(d.ops, 1)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
  });
});

describe('case conversion', () => {
  it('words', () => {
    expect(words('getHTTPResponse code_2')).toEqual(['get', 'HTTP', 'Response', 'code', '2']);
    expect(words('  hello-world  ')).toEqual(['hello', 'world']);
    expect(words('Ça va')).toEqual(['Ça', 'va']);
  });
  const t = 'the quick brown fox';
  it.each([
    ['upper', 'THE QUICK BROWN FOX'],
    ['lower', 'the quick brown fox'],
    ['title', 'The Quick Brown Fox'],
    ['camel', 'theQuickBrownFox'],
    ['pascal', 'TheQuickBrownFox'],
    ['snake', 'the_quick_brown_fox'],
    ['kebab', 'the-quick-brown-fox'],
    ['constant', 'THE_QUICK_BROWN_FOX'],
  ] as const)('%s', (mode, out) => {
    expect(convertCase(t, mode)).toBe(out);
  });
  it('title keeps small words lower except first', () => {
    expect(convertCase('the lord of the rings', 'title')).toBe('The Lord of the Rings');
    expect(convertCase("DON'T stop", 'title')).toBe("Don't Stop");
  });
  it('sentence case', () => {
    expect(convertCase('HELLO THERE. how are you? fine', 'sentence')).toBe(
      'Hello there. How are you? Fine',
    );
  });
  it('identifiers convert between styles, per line', () => {
    expect(convertCase('userId\nHTTPServer\nfirst-name', 'snake')).toBe(
      'user_id\nhttp_server\nfirst_name',
    );
    expect(convertCase('user_id\nFIRST_NAME', 'camel')).toBe('userId\nfirstName');
  });
});

describe('lines', () => {
  const t = ' b\na\n\nB\na\n10\n9 ';
  it('sort is natural and case-insensitive', () => {
    expect(applyLines('b\nA\n10\n9\na', ['sort'])).toBe('9\n10\nA\na\nb');
    expect(applyLines('a\nc\nb', ['sortDesc'])).toBe('c\nb\na');
  });
  it('unique keeps first, case-insensitive by default', () => {
    expect(applyLines('a\nA\nb\na', ['unique'])).toBe('a\nb');
    expect(applyLines('a\nA\nb\na', ['unique'], { caseSensitive: true })).toBe('a\nA\nb');
  });
  it('reverse, trim, remove blanks', () => {
    expect(applyLines('1\n2\n3', ['reverse'])).toBe('3\n2\n1');
    expect(applyLines('  x  \n\ty', ['trim'])).toBe('x\ny');
    expect(applyLines('x\n\n  \ny', ['noBlank'])).toBe('x\ny');
  });
  it('combined ops run in a fixed order', () => {
    expect(applyLines(t, ['sort', 'trim', 'unique', 'noBlank'])).toBe('9\n10\na\nb');
    expect(applyLines(t, ['noBlank', 'unique', 'trim', 'sort'])).toBe('9\n10\na\nb');
  });
  it('CRLF input', () => {
    expect(applyLines('b\r\na', ['sort'])).toBe('a\nb');
  });
});

describe('counts', () => {
  it('ascii', () => {
    expect(counts('Hello world\nsecond line')).toEqual({
      chars: 23,
      charsNoSpaces: 20,
      words: 4,
      lines: 2,
      bytes: 23,
    });
  });
  it('empty', () => {
    expect(counts('')).toEqual({ chars: 0, charsNoSpaces: 0, words: 0, lines: 0, bytes: 0 });
  });
  it('UTF-8 bytes and code points', () => {
    expect(counts('é')).toMatchObject({ chars: 1, bytes: 2 });
    expect(counts('€')).toMatchObject({ chars: 1, bytes: 3 });
    expect(counts('😀')).toMatchObject({ chars: 1, bytes: 4 });
    expect(counts('a\r\nb')).toMatchObject({ lines: 2 });
    expect(counts('a\n')).toMatchObject({ lines: 2 });
  });
  it('fmtBytes', () => {
    expect(fmtBytes(12)).toBe('12 B');
    expect(fmtBytes(2048)).toBe('2.0 KB');
    expect(fmtBytes(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});
