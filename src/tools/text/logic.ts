/** JSON and text helpers. Pure; everything works on strings in memory. */

// ---------- JSON ----------

export interface JsonError {
  message: string;
  /** 1-based. */
  line: number;
  /** 1-based, in characters. */
  column: number;
  offset: number;
}

export type JsonResult =
  | { ok: true; output: string; value: unknown; warnings: string[] }
  | { ok: false; error: JsonError };

/** Offset (0-based) → 1-based line and column. */
export function lineCol(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let last = -1;
  for (let i = 0; i < offset && i < text.length; i++)
    if (text[i] === '\n') {
      line++;
      last = i;
    }
  return { line, column: offset - last };
}

/**
 * Strict JSON scanner that reports where the first error is. Safari's JSON.parse messages
 * have no position, so we find it ourselves.
 */
export function findJsonError(text: string): JsonError | null {
  let i = 0;
  const n = text.length;
  class Fail extends Error {
    constructor(
      msg: string,
      public at: number,
    ) {
      super(msg);
    }
  }
  const fail = (msg: string, at = i): never => {
    throw new Fail(msg, at);
  };
  const ws = () => {
    while (i < n && (text[i] === ' ' || text[i] === '\t' || text[i] === '\n' || text[i] === '\r'))
      i++;
  };
  const describe = (c: string | undefined) =>
    c === undefined ? 'end of text' : c === '\n' ? 'a line break' : `“${c}”`;
  const value = (): void => {
    ws();
    const c = text[i];
    if (c === '{') return object();
    if (c === '[') return array();
    if (c === '"') return string();
    if (c === '-' || (c !== undefined && c >= '0' && c <= '9')) return number();
    for (const lit of ['true', 'false', 'null'])
      if (text.startsWith(lit, i)) {
        i += lit.length;
        return;
      }
    if (c === "'") fail('Strings need double quotes, not single quotes');
    if (c === '}' || c === ']') fail(`Unexpected ${describe(c)}: a value is missing`);
    fail(`Unexpected ${describe(c)}: expected a value`);
  };
  const object = () => {
    i++;
    ws();
    if (text[i] === '}') {
      i++;
      return;
    }
    for (;;) {
      ws();
      if (text[i] === '}') fail('Trailing comma before “}”');
      if (text[i] !== '"')
        fail(
          text[i] === "'"
            ? 'Keys need double quotes, not single quotes'
            : `Expected a "quoted" key, found ${describe(text[i])}`,
        );
      string();
      ws();
      if (text[i] !== ':') fail(`Expected “:” after the key, found ${describe(text[i])}`);
      i++;
      value();
      ws();
      if (text[i] === ',') {
        i++;
        continue;
      }
      if (text[i] === '}') {
        i++;
        return;
      }
      fail(`Expected “,” or “}”, found ${describe(text[i])}`);
    }
  };
  const array = () => {
    i++;
    ws();
    if (text[i] === ']') {
      i++;
      return;
    }
    for (;;) {
      ws();
      if (text[i] === ']') fail('Trailing comma before “]”');
      value();
      ws();
      if (text[i] === ',') {
        i++;
        continue;
      }
      if (text[i] === ']') {
        i++;
        return;
      }
      fail(`Expected “,” or “]”, found ${describe(text[i])}`);
    }
  };
  const string = () => {
    const start = i;
    i++;
    while (i < n) {
      const c = text[i]!;
      if (c === '"') {
        i++;
        return;
      }
      if (c === '\\') {
        const e = text[i + 1];
        if (e === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6)))
            fail('Bad \\u escape: needs 4 hex digits');
          i += 6;
          continue;
        }
        if (e === undefined || !'"\\/bfnrt'.includes(e)) fail(`Bad escape “\\${e ?? ''}”`);
        i += 2;
        continue;
      }
      if (c < ' ')
        fail(
          c === '\n' ? 'Line break inside a string (use \\n)' : 'Control character inside a string',
        );
      i++;
    }
    fail('Unterminated string', start);
  };
  const number = () => {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
    if (!m) fail('Bad number');
    const after = text[i + m![0].length];
    if (after !== undefined && /[0-9.]/.test(after)) fail('Bad number (leading zero or extra “.”)');
    i += m![0].length;
  };
  try {
    ws();
    if (i === n) fail('Empty: no JSON to read');
    value();
    ws();
    if (i < n) fail(`Unexpected ${describe(text[i])} after the end of the JSON`);
    return null;
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    const at = Math.min(e.at, n);
    return { message: e.message, offset: at, ...lineCol(text, at) };
  }
}

const sortDeep = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sortDeep((v as Record<string, unknown>)[k])]),
    );
  return v;
};

/** Numbers JSON.parse can't keep exactly: integers beyond 2^53 or decimals over 17 digits. */
function precisionWarnings(text: string): string[] {
  const out: string[] = [];
  // Only scan outside strings.
  const re = /"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  for (const m of text.matchAll(re)) {
    const t = m[0];
    if (t.startsWith('"')) continue;
    const isInt = /^-?\d+$/.test(t);
    const digits = t.replace(/^-/, '').split(/[eE]/)[0]!.replace('.', '').replace(/^0+/, '');
    if (isInt ? !Number.isSafeInteger(Number(t)) : digits.length > 17) {
      out.push(
        `${t} has more digits than JavaScript numbers keep; the output may change it. Treat long IDs as strings.`,
      );
      if (out.length >= 3) break;
    }
  }
  return out;
}

export function formatJson(
  text: string,
  opts: { indent?: number | 'tab' | 0; sortKeys?: boolean } = {},
): JsonResult {
  const err = findJsonError(text);
  if (err) return { ok: false, error: err };
  let value = JSON.parse(text) as unknown;
  if (opts.sortKeys) value = sortDeep(value);
  const indent = opts.indent === 'tab' ? '\t' : (opts.indent ?? 2);
  const output = indent === 0 ? JSON.stringify(value) : JSON.stringify(value, null, indent);
  return { ok: true, output, value, warnings: precisionWarnings(text) };
}

/** "object with 3 keys", "array of 10 items", "string", ... */
export function describeJson(v: unknown): string {
  if (Array.isArray(v)) return `array of ${v.length} item${v.length === 1 ? '' : 's'}`;
  if (v === null) return 'null';
  if (typeof v === 'object') {
    const k = Object.keys(v).length;
    return `object with ${k} key${k === 1 ? '' : 's'}`;
  }
  return typeof v;
}

// ---------- Diff ----------

export type DiffOp = { type: 'same' | 'add' | 'del'; text: string; a?: number; b?: number };

export const DIFF_MAX_CELLS = 4_000_000;

export interface DiffResult {
  ops: DiffOp[];
  added: number;
  removed: number;
  same: number;
  tooLarge?: boolean;
}

export const splitLines = (s: string) => (s === '' ? [] : s.replace(/\r\n?/g, '\n').split('\n'));

/** Line diff by longest common subsequence. Common head and tail are matched first. */
export function diffLines(
  aText: string,
  bText: string,
  opts: { ignoreWhitespace?: boolean; ignoreCase?: boolean } = {},
): DiffResult {
  const a = splitLines(aText);
  const b = splitLines(bText);
  const key = (s: string) => {
    let k = opts.ignoreWhitespace ? s.trim().replace(/\s+/g, ' ') : s;
    if (opts.ignoreCase) k = k.toLowerCase();
    return k;
  };
  const ka = a.map(key);
  const kb = b.map(key);
  let head = 0;
  while (head < a.length && head < b.length && ka[head] === kb[head]) head++;
  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    ka[a.length - 1 - tail] === kb[b.length - 1 - tail]
  )
    tail++;
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  const ops: DiffOp[] = [];
  for (let i = 0; i < head; i++) ops.push({ type: 'same', text: b[i]!, a: i + 1, b: i + 1 });
  if ((n + 1) * (m + 1) > DIFF_MAX_CELLS) {
    return { ops: [], added: 0, removed: 0, same: 0, tooLarge: true };
  }
  // dp[i][j] = LCS length of a[head+i..] and b[head+j..]
  const W = m + 1;
  const dp = new Uint32Array((n + 1) * W);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i * W + j] =
        ka[head + i] === kb[head + j]
          ? dp[(i + 1) * W + j + 1]! + 1
          : Math.max(dp[(i + 1) * W + j]!, dp[i * W + j + 1]!);
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && ka[head + i] === kb[head + j]) {
      ops.push({ type: 'same', text: b[head + j]!, a: head + i + 1, b: head + j + 1 });
      i++;
      j++;
    } else if (j < m && (i === n || dp[i * W + j + 1]! >= dp[(i + 1) * W + j]!)) {
      ops.push({ type: 'add', text: b[head + j]!, b: head + j + 1 });
      j++;
    } else {
      ops.push({ type: 'del', text: a[head + i]!, a: head + i + 1 });
      i++;
    }
  }
  // Show removals before additions inside each changed block.
  const ordered: DiffOp[] = [];
  let k = 0;
  while (k < ops.length) {
    if (ops[k]!.type === 'same') {
      ordered.push(ops[k++]!);
      continue;
    }
    const block: DiffOp[] = [];
    while (k < ops.length && ops[k]!.type !== 'same') block.push(ops[k++]!);
    ordered.push(
      ...block.filter((o) => o.type === 'del'),
      ...block.filter((o) => o.type === 'add'),
    );
  }
  for (let t = 0; t < tail; t++) {
    const ai = a.length - tail + t;
    const bi = b.length - tail + t;
    ordered.push({ type: 'same', text: b[bi]!, a: ai + 1, b: bi + 1 });
  }
  return {
    ops: ordered,
    added: ordered.filter((o) => o.type === 'add').length,
    removed: ordered.filter((o) => o.type === 'del').length,
    same: ordered.filter((o) => o.type === 'same').length,
  };
}

/** Plain-text diff with "+ ", "- " and "  " markers. */
export function diffText(ops: DiffOp[], contextOnly = false): string {
  const mark = { same: '  ', add: '+ ', del: '- ' } as const;
  const keep = contextOnly ? changedWithContext(ops, 2) : ops.map(() => true);
  const out: string[] = [];
  let skipped = false;
  ops.forEach((o, i) => {
    if (!keep[i]) {
      if (!skipped) out.push('  …');
      skipped = true;
      return;
    }
    skipped = false;
    out.push(mark[o.type] + o.text);
  });
  return out.join('\n');
}

/** Which ops to show: every change plus `ctx` unchanged lines around it. */
export function changedWithContext(ops: DiffOp[], ctx: number): boolean[] {
  const keep = ops.map((o) => o.type !== 'same');
  const out = [...keep];
  keep.forEach((k, i) => {
    if (!k) return;
    for (let d = 1; d <= ctx; d++) {
      if (i - d >= 0) out[i - d] = true;
      if (i + d < ops.length) out[i + d] = true;
    }
  });
  return out;
}

// ---------- Case ----------

export type CaseMode =
  'upper' | 'lower' | 'title' | 'sentence' | 'camel' | 'pascal' | 'snake' | 'kebab' | 'constant';

/** Split an identifier or phrase into words: "getHTTPResponse code_2" → get, HTTP, Response, code, 2. */
export function words(s: string): string[] {
  return (
    s
      .replace(/([a-z\d])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

const cap = (w: string) => w.charAt(0).toLocaleUpperCase() + w.slice(1).toLocaleLowerCase();

const SMALL = new Set('a an and as at but by for in nor of on or the to up via vs'.split(' '));

function convertLine(line: string, mode: CaseMode): string {
  switch (mode) {
    case 'upper':
      return line.toLocaleUpperCase();
    case 'lower':
      return line.toLocaleLowerCase();
    case 'title': {
      let idx = 0;
      return line.replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, (w) => {
        const first = idx++ === 0;
        const lw = w.toLocaleLowerCase();
        return !first && SMALL.has(lw) ? lw : cap(w);
      });
    }
    case 'sentence': {
      const lower = line.toLocaleLowerCase();
      return lower.replace(
        /(^\s*|[.!?]\s+)(\p{L})/gu,
        (_, p: string, c: string) => p + c.toLocaleUpperCase(),
      );
    }
    case 'camel':
    case 'pascal': {
      const w = words(line);
      return w
        .map((x, i) => (i === 0 && mode === 'camel' ? x.toLocaleLowerCase() : cap(x)))
        .join('');
    }
    case 'snake':
      return words(line)
        .map((x) => x.toLocaleLowerCase())
        .join('_');
    case 'kebab':
      return words(line)
        .map((x) => x.toLocaleLowerCase())
        .join('-');
    case 'constant':
      return words(line)
        .map((x) => x.toLocaleUpperCase())
        .join('_');
  }
}

/** Converts each line separately so lists of identifiers keep their lines. */
export function convertCase(text: string, mode: CaseMode): string {
  return text
    .split('\n')
    .map((l) => convertLine(l, mode))
    .join('\n');
}

// ---------- Lines ----------

export type LineOp = 'sort' | 'sortDesc' | 'unique' | 'reverse' | 'trim' | 'noBlank';

const collator = new Intl.Collator('en-CA', { numeric: true, sensitivity: 'base' });

export function applyLines(
  text: string,
  ops: LineOp[],
  opts: { caseSensitive?: boolean } = {},
): string {
  let lines = text.replace(/\r\n?/g, '\n').split('\n');
  // Fixed order so the result doesn't depend on tap order: clean, dedupe, then order.
  if (ops.includes('trim')) lines = lines.map((l) => l.trim());
  if (ops.includes('noBlank')) lines = lines.filter((l) => l.trim() !== '');
  if (ops.includes('unique')) {
    const seen = new Set<string>();
    lines = lines.filter((l) => {
      const k = opts.caseSensitive ? l : l.toLocaleLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  if (ops.includes('sort')) lines = [...lines].sort(collator.compare);
  if (ops.includes('sortDesc')) lines = [...lines].sort((x, y) => collator.compare(y, x));
  if (ops.includes('reverse')) lines = [...lines].reverse();
  return lines.join('\n');
}

// ---------- Counts ----------

export interface Counts {
  chars: number;
  charsNoSpaces: number;
  words: number;
  lines: number;
  bytes: number;
}

export function counts(text: string): Counts {
  const cps = Array.from(text);
  return {
    chars: cps.length,
    charsNoSpaces: cps.filter((c) => !/\s/u.test(c)).length,
    words: (text.match(/\S+/g) ?? []).length,
    lines: text === '' ? 0 : text.split(/\r\n|\r|\n/).length,
    bytes: new TextEncoder().encode(text).length,
  };
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
