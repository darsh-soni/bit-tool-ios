import { useState } from 'preact/hooks';
import { ClipboardPaste, SearchX } from 'lucide-preact';
import { BottomSheet, Section, Row, EmptyState } from '../ui';
import { detect } from '../lib/detect';
import { readClipboard } from './clipboard';
import { TOOLS } from './registry';
import { suggest, type Suggestion } from './suggest';

type State =
  | { step: 'closed' }
  | { step: 'manual'; reason: string }
  | { step: 'results'; text: string; suggestions: Suggestion[] };

export function usePasteDetect() {
  const [state, setState] = useState<State>({ step: 'closed' });
  const run = (text: string) =>
    setState({ step: 'results', text, suggestions: suggest(detect(text), TOOLS) });
  const start = async () => {
    const r = await readClipboard();
    if (r.ok) run(r.text);
    else
      setState({
        step: 'manual',
        reason:
          r.reason === 'empty'
            ? 'The clipboard is empty.'
            : r.reason === 'unsupported'
              ? "This browser can't read the clipboard."
              : 'Paste was cancelled or blocked.',
      });
  };
  return { state, setState, start, run };
}

export function PasteSheet({ ctl }: { ctl: ReturnType<typeof usePasteDetect> }) {
  const { state, setState, run } = ctl;
  const [manual, setManual] = useState('');
  const close = () => setState({ step: 'closed' });
  return (
    <BottomSheet open={state.step !== 'closed'} onClose={close} title="Paste & detect">
      {state.step === 'manual' && (
        <>
          <p class="t-subhead muted">
            {state.reason} Paste the text below instead (long-press, then Paste).
          </p>
          <div class="group">
            <div class="input-row">
              <label class="input-label" for="paste-manual">
                Text to detect
              </label>
              <textarea
                id="paste-manual"
                class="input"
                style={{ width: '100%' }}
                value={manual}
                autocapitalize="off"
                autocorrect="off"
                spellcheck={false}
                onInput={(e) => setManual((e.currentTarget as HTMLTextAreaElement).value)}
              />
            </div>
          </div>
          <button
            type="button"
            class="btn btn-primary btn-block"
            style={{ marginTop: '12px' }}
            disabled={!manual.trim()}
            onClick={() => run(manual)}
          >
            Detect
          </button>
        </>
      )}
      {state.step === 'results' && (
        <>
          <p
            class="t-footnote muted mono"
            style={{ margin: '4px 0 0', maxHeight: '3.2em', overflow: 'hidden' }}
          >
            {state.text.length > 140 ? `${state.text.slice(0, 140)}…` : state.text}
          </p>
          {state.suggestions.length === 0 ? (
            <EmptyState
              icon={<SearchX size={36} aria-hidden="true" />}
              title="Not recognised"
              text="Paste a domain, email address, IP, CIDR, MAC, JWT, Base64, URL-encoded text, email headers, GUID or Unix time."
            />
          ) : (
            state.suggestions.map((s, i) => (
              <Section
                key={i}
                header={`${s.label}${s.detection.hint ? ` · ${s.detection.hint}` : ''}`}
              >
                {s.tools.length === 0 ? (
                  <Row
                    label="No tool for this yet"
                    detail="Email header analysis arrives in Phase 2."
                  />
                ) : (
                  s.tools.map(({ tool, href }) => {
                    const Icon = tool.icon;
                    return (
                      <Row
                        key={tool.id}
                        href={href}
                        icon={
                          <span class="row-icon" aria-hidden="true">
                            <Icon size={18} />
                          </span>
                        }
                        label={tool.name}
                        detail={
                          tool.available ? (
                            <span class="mono">{s.detection.value.slice(0, 60)}</span>
                          ) : (
                            `Coming in Phase ${tool.phase}`
                          )
                        }
                      />
                    );
                  })
                )}
              </Section>
            ))
          )}
          <button
            type="button"
            class="btn btn-plain btn-block"
            style={{ marginTop: '12px' }}
            onClick={() => setState({ step: 'manual', reason: 'Try different text.' })}
          >
            <ClipboardPaste size={18} aria-hidden="true" /> Type or paste something else
          </button>
        </>
      )}
    </BottomSheet>
  );
}
