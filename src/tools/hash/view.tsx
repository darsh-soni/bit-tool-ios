import { useEffect, useRef, useState } from 'preact/hooks';
import { Eraser, FileUp, FingerprintPattern } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { recordResult } from '../../app/state';
import {
  Section,
  InputRow,
  ResultRow,
  EmptyState,
  StatusPill,
  SegmentedControl,
  SwitchRow,
  ExportButton,
  Loading,
} from '../../ui';
import type { ExportDoc, Pairs } from '../../lib/export';
import {
  ALGORITHMS,
  CHUNK_BYTES,
  LARGE_FILE_BYTES,
  Md5,
  compareExpected,
  digest,
  formatBytes,
  guessAlgorithm,
  isAlgorithm,
  toBase64,
  toHex,
  utf8,
  type Algorithm,
} from './logic';
import './style.css';

type Digests = Partial<Record<Algorithm, Uint8Array>>;
type Mode = 'text' | 'file';

const SAMPLE = 'hello world';

async function hashFile(
  file: File,
  alg: Algorithm,
  onProgress: (fraction: number) => void,
): Promise<Uint8Array> {
  if (alg === 'MD5') {
    // MD5 is ours, so it can run in chunks without holding the whole file in memory.
    const h = new Md5();
    for (let off = 0; off < file.size; off += CHUNK_BYTES) {
      const chunk = new Uint8Array(await file.slice(off, off + CHUNK_BYTES).arrayBuffer());
      h.update(chunk);
      onProgress(Math.min(1, (off + CHUNK_BYTES) / file.size));
    }
    return h.digest();
  }
  // SubtleCrypto has no streaming API: the whole file has to be in memory.
  return digest(alg, new Uint8Array(await file.arrayBuffer()));
}

export default function HashView() {
  // Text is kept in memory only: a deep-link `q` is read once, then removed from the URL so
  // whatever was hashed doesn't linger in browser history.
  const [qParam] = useParam('q');
  const [q, setQ] = useState(qParam);
  useEffect(() => {
    if (qParam) {
      setQ(qParam);
      updateParams({ q: undefined });
    }
  }, [qParam]);
  const [algParam] = useParam('alg', 'SHA-256');
  const alg: Algorithm = isAlgorithm(algParam) ? algParam : 'SHA-256';
  const [mode, setMode] = useState<Mode>('text');
  const [upper, setUpper] = useState(false);
  const [expected, setExpected] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [digests, setDigests] = useState<Digests>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const runId = useRef(0);

  const guessed = guessAlgorithm(expected);
  const compareAlg = guessed ?? alg;

  // Text: hash with every algorithm (cheap), so the compare can auto-pick by length.
  useEffect(() => {
    if (mode !== 'text') return;
    const id = ++runId.current;
    setError(null);
    if (!q) {
      setDigests({});
      return;
    }
    const data = utf8(q);
    void Promise.all(ALGORITHMS.map(async (a) => [a, await digest(a, data)] as const))
      .then((pairs) => {
        if (id === runId.current) setDigests(Object.fromEntries(pairs) as Digests);
      })
      .catch((e: unknown) => {
        if (id === runId.current) setError(e instanceof Error ? e.message : String(e));
      });
  }, [q, mode]);

  // File: hash only what's needed (the chosen algorithm and the one the expected value implies).
  useEffect(() => {
    if (mode !== 'file' || !file) return;
    const needed = [...new Set([alg, compareAlg])].filter((a) => !digests[a]);
    if (!needed.length) return;
    const id = ++runId.current;
    setError(null);
    setBusy(0);
    void (async () => {
      try {
        const out: Digests = {};
        for (const a of needed) {
          out[a] = await hashFile(file, a, (f) => id === runId.current && setBusy(f));
          if (id !== runId.current) return;
        }
        setDigests((d) => ({ ...d, ...out }));
        const main = out[alg];
        if (main)
          void recordResult({
            toolId: 'hash',
            title: `${alg} of ${file.name}`,
            summary: `${formatBytes(file.size)} · ${toHex(main).slice(0, 16)}…`,
            href: `#/hash?alg=${alg}`,
          });
      } catch (e) {
        if (id === runId.current)
          setError(
            e instanceof Error && e.name === 'NotReadableError'
              ? "Couldn't read the file. Try picking it again."
              : `Couldn't hash the file${e instanceof Error ? `: ${e.message}` : ''}. Large files can run out of memory on iPhone.`,
          );
      } finally {
        if (id === runId.current) setBusy(null);
      }
    })();
  }, [file, alg, compareAlg, mode]);

  // Text: record once typing settles. The text itself isn't stored (it may be sensitive).
  const textHex = mode === 'text' && digests[alg] ? toHex(digests[alg]) : '';
  useEffect(() => {
    if (!textHex) return;
    const t = setTimeout(() => {
      void recordResult({
        toolId: 'hash',
        title: `${alg} of text`,
        summary: `${textHex.slice(0, 16)}…`,
        href: `#/hash?alg=${alg}`,
      });
    }, 2000);
    return () => clearTimeout(t);
  }, [textHex]);

  const switchMode = (m: Mode) => {
    runId.current++;
    setMode(m);
    setDigests({});
    setBusy(null);
    setError(null);
  };

  const clear = () => {
    runId.current++;
    setQ('');
    setFile(null);
    setExpected('');
    setDigests({});
    setBusy(null);
    setError(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  const d = digests[alg];
  const cmpDigest = digests[compareAlg];
  const match = cmpDigest ? compareExpected(expected, cmpDigest) : null;
  const hasInput = mode === 'text' ? q !== '' : !!file;
  const inputLabel =
    mode === 'text'
      ? `Text (${q.length} character${q.length === 1 ? '' : 's'}, UTF-8)`
      : file
        ? `${file.name} (${formatBytes(file.size)})`
        : '';

  const doc = (): ExportDoc | null => {
    if (!d) return null;
    const rows: Pairs = [
      [`${alg} (hex)`, toHex(d, upper)],
      [`${alg} (Base64)`, toBase64(d)],
    ];
    if (match !== null)
      rows.push([
        `Compare (${compareAlg})`,
        match ? 'Match' : `No match (expected ${expected.trim()})`,
      ]);
    return { title: `${alg} checksum`, inputs: [['Input', inputLabel]], results: rows };
  };

  return (
    <ToolScreen
      id="hash"
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" disabled={!hasInput} onClick={clear}>
            <Eraser size={18} aria-hidden="true" />
            Clear
          </button>
          <ExportButton doc={doc} primary />
        </>
      }
    >
      <div class="pad">
        <SegmentedControl<Mode>
          label="Input"
          value={mode}
          onChange={switchMode}
          options={[
            { value: 'text', label: 'Text' },
            { value: 'file', label: 'File' },
          ]}
        />
      </div>

      {mode === 'text' ? (
        <Section footer="Hashed as UTF-8 exactly as typed (spaces and line breaks count).">
          <InputRow label="Text" value={q} onInput={setQ} placeholder="Text to hash" multiline />
        </Section>
      ) : (
        <Section
          footer={
            file && file.size > LARGE_FILE_BYTES
              ? undefined
              : 'The file stays on this device. Pick from Files, iCloud Drive or Photos.'
          }
        >
          <label class="row hash-file-row">
            <FileUp size={22} aria-hidden="true" />
            <span class="row-main">
              <span style={{ display: 'block' }}>{file ? file.name : 'Choose a file…'}</span>
              {file && <span class="t-footnote muted">{formatBytes(file.size)}</span>}
            </span>
            <input
              ref={fileInput}
              type="file"
              class="visually-hidden"
              onChange={(e) => {
                runId.current++;
                setDigests({});
                setFile((e.currentTarget as HTMLInputElement).files?.[0] ?? null);
              }}
            />
          </label>
          {file && file.size > LARGE_FILE_BYTES && (
            <div class="row">
              <StatusPill
                status="warn"
                label="Large file"
                fix={`${formatBytes(file.size)}. iOS web apps can't stream into SHA hashing, so the whole file is loaded into memory and Safari may reload the page. MD5 is computed in chunks and is safer for big files; on a computer, use certutil or shasum.`}
              />
            </div>
          )}
        </Section>
      )}

      <div class="pad">
        <div class="chips" role="group" aria-label="Algorithm">
          {ALGORITHMS.map((a) => (
            <button
              key={a}
              type="button"
              class="chip"
              aria-pressed={a === alg}
              onClick={() => updateParams({ alg: a === 'SHA-256' ? undefined : a })}
            >
              {a}
            </button>
          ))}
        </div>
      </div>

      {!hasInput && (
        <EmptyState
          icon={<FingerprintPattern size={40} aria-hidden="true" />}
          title="Hash"
          text="MD5 and SHA checksums for text or a file, to check a download against the vendor's value. Works offline."
          sample={`"${SAMPLE}"`}
          onSample={() => {
            switchMode('text');
            setQ(SAMPLE);
          }}
        />
      )}

      {busy !== null && (
        <Loading
          label={busy > 0 ? `Hashing… ${Math.round(busy * 100)}%` : 'Reading and hashing the file…'}
        />
      )}
      {error && (
        <p class="section-footer" role="alert">
          {error}
        </p>
      )}

      {hasInput && d && (
        <>
          <Section
            header={alg}
            footer={
              alg === 'MD5' || alg === 'SHA-1'
                ? `${alg} is fine for checking downloads but not for security.`
                : undefined
            }
          >
            <ResultRow label="Hex" value={toHex(d, upper)} />
            <ResultRow label="Base64" value={toBase64(d)} />
            <SwitchRow label="Uppercase hex" checked={upper} onChange={setUpper} />
          </Section>

          {mode === 'text' && (
            <Section header="Other algorithms">
              {ALGORITHMS.filter((a) => a !== alg && digests[a]).map((a) => (
                <ResultRow key={a} label={a} value={toHex(digests[a]!, upper)} />
              ))}
            </Section>
          )}
        </>
      )}

      {hasInput && (
        <Section
          header="Compare with expected"
          footer={
            guessed && guessed !== alg
              ? `Length matches ${guessed}, so it's compared with the ${guessed} hash.`
              : 'Case, spaces and colons are ignored. Hex or Base64.'
          }
        >
          <InputRow
            label="Expected checksum"
            value={expected}
            onInput={setExpected}
            placeholder="Paste the vendor's checksum"
            enterKeyHint="done"
          />
          {match !== null && (
            <div class="row">
              <StatusPill
                status={match ? 'ok' : 'fail'}
                label={match ? 'Match' : 'No match'}
                fix={
                  match
                    ? `The ${compareAlg} hash is identical.`
                    : `The ${compareAlg} hash is different. Re-download or check you have the right file and algorithm.`
                }
              />
            </div>
          )}
        </Section>
      )}
    </ToolScreen>
  );
}
