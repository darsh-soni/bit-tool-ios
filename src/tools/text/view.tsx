import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { ArrowUpToLine, Braces, Copy, Eraser } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import { copyText } from '../../app/clipboard';
import type { ExportDoc } from '../../lib/export';
import {
  EmptyState,
  ExportButton,
  InputRow,
  Section,
  SegmentedControl,
  StatusPill,
  SwitchRow,
} from '../../ui';
import {
  applyLines,
  changedWithContext,
  convertCase,
  counts,
  describeJson,
  diffLines,
  diffText,
  fmtBytes,
  formatJson,
  type CaseMode,
  type LineOp,
} from './logic';
import './style.css';

type Mode = 'json' | 'diff' | 'case' | 'lines';
type Indent = '2' | '4' | 'tab' | 'min';

// Text lives only in memory for this session (never in the URL or storage).
const textA = signal('');
const textB = signal('');
const lineOps = signal<LineOp[]>([]);

const SAMPLE_JSON =
  '{"site":"Main office","vlans":[{"id":10,"name":"Data"},{"id":20,"name":"Voice",}]}';
const SAMPLE_A = 'switch-01\nswitch-02\nap-lobby\nap-boardroom\nprinter-2f';
const SAMPLE_B = 'switch-01\nswitch-03\nap-lobby\nap-boardroom\nap-warehouse\nprinter-2f';

const CASES: { value: CaseMode; label: string }[] = [
  { value: 'upper', label: 'UPPER' },
  { value: 'lower', label: 'lower' },
  { value: 'title', label: 'Title Case' },
  { value: 'sentence', label: 'Sentence case' },
  { value: 'camel', label: 'camelCase' },
  { value: 'pascal', label: 'PascalCase' },
  { value: 'snake', label: 'snake_case' },
  { value: 'kebab', label: 'kebab-case' },
  { value: 'constant', label: 'CONSTANT_CASE' },
];

const LINE_OPS: { value: LineOp; label: string }[] = [
  { value: 'trim', label: 'Trim' },
  { value: 'noBlank', label: 'Remove blanks' },
  { value: 'unique', label: 'Unique' },
  { value: 'sort', label: 'Sort A→Z' },
  { value: 'sortDesc', label: 'Sort Z→A' },
  { value: 'reverse', label: 'Reverse' },
];

function CountsLine({ text }: { text: string }) {
  const c = counts(text);
  return (
    <p class="section-footer" aria-live="polite">
      {c.chars.toLocaleString('en-CA')} characters ({c.charsNoSpaces.toLocaleString('en-CA')}{' '}
      without spaces) · {c.words.toLocaleString('en-CA')} words · {c.lines.toLocaleString('en-CA')}{' '}
      lines · {fmtBytes(c.bytes)} UTF-8
    </p>
  );
}

export default function TextView() {
  const [m] = useParam('m');
  const mode: Mode = m === 'diff' || m === 'case' || m === 'lines' ? m : 'json';
  const [indentP, setIndent] = useParam('indent', '2');
  const [sortP, setSort] = useParam('sort');
  const [caseP, setCase] = useParam('case', 'title');
  const [ws, setWs] = useParam('ws');
  const [ic, setIc] = useParam('ic');
  const [ctx, setCtx] = useParam('ctx');
  const [cs, setCs] = useParam('cs');

  const a = textA.value;
  const b = textB.value;
  const indent: Indent = (['2', '4', 'tab', 'min'] as const).find((x) => x === indentP) ?? '2';
  const caseMode = CASES.find((c) => c.value === caseP)?.value ?? 'title';

  // ---- compute ----
  const json =
    mode === 'json' && a.trim()
      ? formatJson(a, {
          indent: indent === 'min' ? 0 : indent === 'tab' ? 'tab' : Number(indent),
          sortKeys: sortP === '1',
        })
      : null;
  const diff =
    mode === 'diff' && (a || b)
      ? diffLines(a, b, { ignoreWhitespace: ws === '1', ignoreCase: ic === '1' })
      : null;
  let output: string | null = null;
  if (json?.ok) output = json.output;
  if (mode === 'case' && a) output = convertCase(a, caseMode);
  if (mode === 'lines' && a) output = applyLines(a, lineOps.value, { caseSensitive: cs === '1' });
  if (diff && !diff.tooLarge) output = diffText(diff.ops, ctx === '1');

  const jsonOk = json?.ok === true;
  useEffect(() => {
    if (!json?.ok) return;
    const t = setTimeout(() => {
      // Never the text itself: it may hold anything.
      void recordResult({
        toolId: 'text',
        title: 'Valid JSON',
        summary: describeJson(json.value),
        href: '#/text',
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [jsonOk]);

  const doc = (): ExportDoc | null => {
    if (output === null) return null;
    const title =
      mode === 'json'
        ? 'JSON'
        : mode === 'diff'
          ? `Text comparison (+${diff!.added} −${diff!.removed})`
          : mode === 'case'
            ? `Text (${CASES.find((c) => c.value === caseMode)!.label})`
            : 'Lines';
    return { title, results: output };
  };

  const empty = mode === 'diff' ? !a && !b : !a;

  const sample = () => {
    if (mode === 'json') textA.value = SAMPLE_JSON;
    else if (mode === 'diff') {
      textA.value = SAMPLE_A;
      textB.value = SAMPLE_B;
    } else if (mode === 'case') textA.value = 'customer site address';
    else textA.value = 'switch-02\n  ap-lobby\nswitch-01\n\nap-lobby\nprinter-2f';
  };

  return (
    <ToolScreen
      id="text"
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-primary"
            disabled={output === null}
            onClick={() => output !== null && void copyText(output)}
          >
            <Copy size={18} aria-hidden="true" /> Copy result
          </button>
          <ExportButton doc={doc} label="Note" />
        </>
      }
    >
      <div class="pad">
        <SegmentedControl
          label="Tool"
          value={mode}
          onChange={(v) => updateParams({ m: v === 'json' ? undefined : v })}
          options={[
            { value: 'json', label: 'JSON' },
            { value: 'diff', label: 'Compare' },
            { value: 'case', label: 'Case' },
            { value: 'lines', label: 'Lines' },
          ]}
        />
      </div>

      <Section footer={<CountsLine text={a} />}>
        <div class="text-input">
          <InputRow
            label={mode === 'diff' ? 'Original' : mode === 'json' ? 'JSON' : 'Text'}
            value={a}
            onInput={(v) => (textA.value = v)}
            multiline
          />
        </div>
      </Section>
      {mode === 'diff' && (
        <Section footer={<CountsLine text={b} />}>
          <div class="text-input">
            <InputRow label="Changed" value={b} onInput={(v) => (textB.value = v)} multiline />
          </div>
        </Section>
      )}
      {!empty && (
        <div class="pad text-tools">
          <button
            type="button"
            class="btn btn-plain btn-small"
            onClick={() => {
              textA.value = '';
              textB.value = '';
            }}
          >
            <Eraser size={18} aria-hidden="true" /> Clear
          </button>
          {output !== null && mode !== 'diff' && (
            <button
              type="button"
              class="btn btn-plain btn-small"
              onClick={() => (textA.value = output!)}
            >
              <ArrowUpToLine size={18} aria-hidden="true" /> Use result as input
            </button>
          )}
        </div>
      )}

      {empty && (
        <EmptyState
          icon={<Braces size={40} aria-hidden="true" />}
          title={
            mode === 'json'
              ? 'Format and check JSON'
              : mode === 'diff'
                ? 'Compare two texts'
                : mode === 'case'
                  ? 'Change case'
                  : 'Clean up lines'
          }
          text="Text stays in memory on this device and is cleared when the app closes. Works offline."
          sample={mode === 'json' ? 'broken JSON' : 'example'}
          onSample={sample}
        />
      )}

      {/* ---- options ---- */}
      {mode === 'json' && (
        <Section header="Indent (spaces) and keys">
          <div class="pad">
            <SegmentedControl
              label="Indent"
              value={indent}
              onChange={(v) => setIndent(v)}
              options={[
                { value: '2', label: '2' },
                { value: '4', label: '4' },
                { value: 'tab', label: 'Tab' },
                { value: 'min', label: 'Minify' },
              ]}
            />
          </div>
          <SwitchRow
            label="Sort keys"
            detail="A→Z at every level; arrays keep their order"
            checked={sortP === '1'}
            onChange={(v) => setSort(v ? '1' : '')}
          />
        </Section>
      )}
      {mode === 'diff' && (
        <Section header="Options">
          <SwitchRow
            label="Ignore spacing"
            detail="Leading, trailing and repeated spaces"
            checked={ws === '1'}
            onChange={(v) => setWs(v ? '1' : '')}
          />
          <SwitchRow
            label="Ignore case"
            checked={ic === '1'}
            onChange={(v) => setIc(v ? '1' : '')}
          />
          <SwitchRow
            label="Changes only"
            detail="Hide unchanged lines except 2 around each change"
            checked={ctx === '1'}
            onChange={(v) => setCtx(v ? '1' : '')}
          />
        </Section>
      )}
      {mode === 'case' && (
        <div class="pad">
          <div class="chips" role="group" aria-label="Case">
            {CASES.map((c) => (
              <button
                key={c.value}
                type="button"
                class="chip"
                aria-pressed={c.value === caseMode}
                onClick={() => setCase(c.value)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <p class="t-footnote muted text-note">
            camel, Pascal, snake, kebab and CONSTANT convert each line separately.
          </p>
        </div>
      )}
      {mode === 'lines' && (
        <>
          <div class="pad">
            <div class="chips" role="group" aria-label="Line operations">
              {LINE_OPS.map((o) => {
                const on = lineOps.value.includes(o.value);
                return (
                  <button
                    key={o.value}
                    type="button"
                    class="chip"
                    aria-pressed={on}
                    onClick={() => {
                      let next = on
                        ? lineOps.value.filter((x) => x !== o.value)
                        : [...lineOps.value, o.value];
                      if (!on && o.value === 'sort') next = next.filter((x) => x !== 'sortDesc');
                      if (!on && o.value === 'sortDesc') next = next.filter((x) => x !== 'sort');
                      lineOps.value = next;
                    }}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            <p class="t-footnote muted text-note">
              Applied in this order: trim, remove blanks, unique, sort, reverse. Sorting is natural
              (2 before 10).
            </p>
          </div>
          <Section>
            <SwitchRow
              label="Case-sensitive unique"
              detail="Off: “Apple” and “apple” count as the same line"
              checked={cs === '1'}
              onChange={(v) => setCs(v ? '1' : '')}
            />
          </Section>
        </>
      )}

      {/* ---- results ---- */}
      {json && !json.ok && (
        <div class="card notice text-card" role="alert">
          <StatusPill
            status="fail"
            label="Invalid JSON"
            fix={`Line ${json.error.line}, column ${json.error.column}: ${json.error.message}`}
          />
          <ErrorContext text={a} line={json.error.line} column={json.error.column} />
        </div>
      )}
      {json?.ok && (
        <div class="card notice text-card stack">
          <StatusPill status="ok" label="Valid JSON" fix={describeJson(json.value)} />
          {json.warnings.map((w) => (
            <StatusPill key={w} status="warn" label="Precision" fix={w} />
          ))}
        </div>
      )}

      {diff?.tooLarge && (
        <div class="card notice text-card" role="alert">
          <StatusPill
            status="warn"
            label="Too large"
            fix="These texts are too different to compare line by line on a phone. Compare smaller parts."
          />
        </div>
      )}
      {diff && !diff.tooLarge && (
        <Section
          header={`Differences · ${diff.added} added, ${diff.removed} removed`}
          footer="+ added (in Changed only), − removed (in Original only)."
        >
          {diff.added + diff.removed === 0 ? (
            <div class="pad">
              <StatusPill status="ok" label="Same" fix="No differences in the lines compared." />
            </div>
          ) : (
            <DiffView ops={diff.ops} contextOnly={ctx === '1'} />
          )}
        </Section>
      )}

      {output !== null && mode !== 'diff' && (
        <Section header="Result" footer={<CountsLine text={output} />}>
          <pre class="mono text-out" tabIndex={0} aria-label="Result">
            {output}
          </pre>
        </Section>
      )}
    </ToolScreen>
  );
}

function ErrorContext({ text, line, column }: { text: string; line: number; column: number }) {
  const src = text.split('\n')[line - 1] ?? '';
  // Show a phone-width window: 16 characters before the error, 16 after.
  const start = Math.max(0, column - 17);
  const snippet = src.slice(start, column + 16);
  const caret = ' '.repeat(Math.max(0, column - 1 - start)) + '^';
  return (
    <pre class="mono text-err" aria-label={`Line ${line}: ${src.trim()}`}>
      {snippet}
      {'\n'}
      {caret}
    </pre>
  );
}

function DiffView({
  ops,
  contextOnly,
}: {
  ops: ReturnType<typeof diffLines>['ops'];
  contextOnly: boolean;
}) {
  const keep = contextOnly ? changedWithContext(ops, 2) : null;
  const rows: JSX.Element[] = [];
  let gap = false;
  ops.forEach((o, i) => {
    if (keep && !keep[i]) {
      if (!gap)
        rows.push(
          <div key={`g${i}`} class="text-diff-gap" aria-label="Unchanged lines hidden">
            …
          </div>,
        );
      gap = true;
      return;
    }
    gap = false;
    const mark = o.type === 'add' ? '+' : o.type === 'del' ? '−' : ' ';
    const label = o.type === 'add' ? 'Added' : o.type === 'del' ? 'Removed' : 'Same';
    rows.push(
      <div key={i} class={`text-diff-line text-diff-${o.type}`}>
        <span class="text-diff-no" aria-hidden="true">
          {o.type === 'add' ? '' : o.a}
        </span>
        <span class="text-diff-no" aria-hidden="true">
          {o.type === 'del' ? '' : o.b}
        </span>
        <span class="text-diff-mark" aria-label={label}>
          {mark}
        </span>
        <span class="text-diff-text">{o.text || ' '}</span>
      </div>,
    );
  });
  return <div class="mono text-diff">{rows}</div>;
}
