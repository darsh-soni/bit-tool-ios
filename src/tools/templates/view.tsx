import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Copy, Mail, MessageSquareText, Pencil, Plus, Share } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam, updateParams } from '../../app/params';
import { copyText } from '../../app/clipboard';
import { toast } from '../../app/toast';
import { recordResult } from '../../app/state';
import { shareText, type ExportDoc } from '../../lib/export';
import type { MessageTemplate } from '../../lib/storage';
import { Section, Row, InputRow, ResultRow, EmptyState, BottomSheet, ExportButton } from '../../ui';
import {
  fillTemplate,
  labelFor,
  mailtoHref,
  missing,
  placeholders,
  splitSubject,
  validateTemplate,
  type TemplateDraft,
} from './logic';
import {
  addTemplate,
  deleteTemplate,
  listTemplates,
  loadRemembered,
  saveRemembered,
  updateTemplate,
} from './store';
import './style.css';

type Editing = { id?: number; draft: TemplateDraft } | null;

export default function TemplatesView() {
  const [id] = useParam('id');
  const [list, setList] = useState<MessageTemplate[] | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const reload = () =>
    listTemplates().then(setList, (e: unknown) =>
      toast(`Couldn't load templates: ${String(e)}`, 4000),
    );
  useEffect(() => {
    void reload();
  }, []);

  const current = id && list ? list.find((t) => String(t.id) === id) : undefined;
  const editor = (
    <TemplateEditor
      editing={editing}
      onClose={() => setEditing(null)}
      onSaved={async (newId) => {
        await reload();
        if (newId !== undefined) updateParams({ id: String(newId) });
      }}
      onDeleted={async () => {
        updateParams({ id: undefined });
        await reload();
      }}
    />
  );

  if (current)
    return (
      <FillView
        key={current.id}
        tpl={current}
        onEdit={() =>
          setEditing({ id: current.id, draft: { name: current.name, body: current.body } })
        }
      >
        {editor}
      </FillView>
    );

  return (
    <ToolScreen
      id="templates"
      actionBar={
        <button
          type="button"
          class="btn btn-primary"
          onClick={() => setEditing({ draft: { name: '', body: '' } })}
        >
          <Plus size={20} aria-hidden="true" />
          New template
        </button>
      }
    >
      {id && list && (
        <p class="section-footer" role="alert">
          That template doesn't exist any more. Pick one below.
        </p>
      )}
      {list && list.length === 0 && (
        <EmptyState
          icon={<MessageSquareText size={40} aria-hidden="true" />}
          title="No templates"
          text="Write a message once with {placeholders}, then fill in the blanks and share it."
          sample="an ETA message"
          onSample={() =>
            setEditing({
              draft: {
                name: 'On my way',
                body: "Hi {first_name}, this is {tech_name}. I'm on my way and should arrive around {eta}.",
              },
            })
          }
        />
      )}
      {list && list.length > 0 && (
        <Section header="Templates" footer="Tap a template to fill it in and share it.">
          {list.map((t) => {
            const n = placeholders(t.body).length;
            return (
              <Row
                key={t.id}
                href={`#/templates?id=${t.id}`}
                label={t.name}
                detail={n ? `${n} blank${n === 1 ? '' : 's'} to fill` : 'No blanks'}
              />
            );
          })}
        </Section>
      )}
      {editor}
    </ToolScreen>
  );
}

function FillView({
  tpl,
  onEdit,
  children,
}: {
  tpl: MessageTemplate;
  onEdit: () => void;
  children: ComponentChildren;
}) {
  const names = useMemo(() => placeholders(tpl.body), [tpl.body]);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const r = loadRemembered();
    return Object.fromEntries(names.filter((n) => r[n]).map((n) => [n, r[n]!]));
  });
  const filled = fillTemplate(tpl.body, values);
  const { subject, body } = splitSubject(filled);
  const blanks = missing(tpl.body, values);

  const finish = (how: string) => {
    saveRemembered(values);
    void recordResult({
      toolId: 'templates',
      title: tpl.name,
      summary: `Message ${how}`,
      href: `#/templates?id=${tpl.id}`,
    });
  };
  const plain = subject ? `${subject}\n\n${body}` : body;

  const share = async () => {
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      if (await shareText(subject ?? tpl.name, body)) finish('shared');
      return;
    }
    await copyText(plain, { quiet: true });
    toast("Sharing isn't available here, so the message was copied instead.", 4000);
    finish('copied');
  };

  const doc = (): ExportDoc => ({
    title: subject ?? tpl.name,
    inputs: names.filter((n) => values[n]?.trim()).map((n) => [labelFor(n), values[n]!]),
    results: body,
  });

  return (
    <ToolScreen
      id="templates"
      actions={
        <button type="button" class="icon-btn" aria-label="Edit template" onClick={onEdit}>
          <Pencil size={22} aria-hidden="true" />
        </button>
      }
      actionBar={
        <>
          <button type="button" class="btn btn-primary" onClick={() => void share()}>
            <Share size={20} aria-hidden="true" />
            Share
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            onClick={async () => {
              if (await copyText(plain)) finish('copied');
            }}
          >
            <Copy size={18} aria-hidden="true" />
            Copy
          </button>
        </>
      }
    >
      <h2 class="t-title templates-title">{tpl.name}</h2>
      <a class="chip" href="#/templates">
        All templates
      </a>
      {names.length > 0 && (
        <Section header="Fill in">
          {names.map((n) => (
            <InputRow
              key={n}
              id={`tpl-${n}`}
              label={labelFor(n)}
              value={values[n] ?? ''}
              onInput={(v) => setValues({ ...values, [n]: v })}
              placeholder={`{${n}}`}
              enterKeyHint="next"
            />
          ))}
        </Section>
      )}
      {subject !== undefined && (
        <Section header="Subject">
          <ResultRow label="Subject" value={subject} mono={false} />
        </Section>
      )}
      <Section
        header="Preview"
        footer={
          blanks.length
            ? `Still blank: ${blanks.map((b) => `{${b}}`).join(', ')}. Blanks stay visible in the message.`
            : 'Ready to send.'
        }
      >
        <div class="templates-preview" aria-live="polite">
          {body}
        </div>
      </Section>
      <div class="pad stack">
        <a class="btn btn-secondary btn-block" href={mailtoHref(subject, body)}>
          <Mail size={18} aria-hidden="true" />
          Open in Mail
        </a>
        <p class="t-footnote muted" style={{ margin: 0 }}>
          Some apps ignore the subject from the share sheet; Open in Mail fills it in. Your name and
          other sender details are remembered on this device; nothing else is saved.
        </p>
        <ExportButton doc={doc} label="Copy as note" />
      </div>
      {children}
    </ToolScreen>
  );
}

function TemplateEditor({
  editing,
  onClose,
  onSaved,
  onDeleted,
}: {
  editing: Editing;
  onClose: () => void;
  onSaved: (newId?: number) => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<TemplateDraft>({ name: '', body: '' });
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (editing) {
      setDraft(editing.draft);
      setTried(false);
    }
  }, [editing]);
  const errs = validateTemplate(draft);
  const isNew = editing?.id === undefined;
  const names = placeholders(draft.body);

  const save = async () => {
    setTried(true);
    if (errs.name || errs.body) return;
    try {
      if (isNew) {
        const id = await addTemplate(draft);
        onClose();
        await onSaved(id);
        toast('Template added');
      } else {
        await updateTemplate(editing!.id!, draft);
        onClose();
        await onSaved();
        toast('Template saved');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 4000);
    }
  };

  const remove = async () => {
    if (!editing?.id || !confirm(`Delete the template “${draft.name || 'Untitled'}”?`)) return;
    await deleteTemplate(editing.id);
    onClose();
    await onDeleted();
    toast('Template deleted');
  };

  return (
    <BottomSheet
      open={!!editing}
      onClose={onClose}
      title={isNew ? 'New template' : 'Edit template'}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div class="group" style={{ marginTop: '12px' }}>
          <InputRow
            id="tpl-edit-name"
            label="Name"
            value={draft.name}
            onInput={(name) => setDraft({ ...draft, name })}
            placeholder="Site visit summary"
            paste={false}
            enterKeyHint="next"
          />
          <InputRow
            id="tpl-edit-body"
            label="Message"
            multiline
            value={draft.body}
            onInput={(body) => setDraft({ ...draft, body })}
            placeholder={'Subject: Optional subject line\n\nHi {first_name}, …\n{tech_name}'}
          />
        </div>
        {tried && (errs.name || errs.body) && (
          <p class="section-footer" role="alert" style={{ color: 'var(--fail)' }}>
            {errs.name ?? errs.body}
          </p>
        )}
        <p class="section-footer">
          Put blanks in braces, like {'{first_name}'}. A first line starting “Subject:” sets the
          subject. Type {'{{'} for a literal brace.
          {names.length > 0 && (
            <>
              {' '}
              Blanks: <span class="mono">{names.map((n) => `{${n}}`).join(' ')}</span>
            </>
          )}
        </p>
        <div class="stack" style={{ marginTop: '16px' }}>
          <button type="submit" class="btn btn-primary btn-block">
            {isNew ? 'Add template' : 'Save'}
          </button>
          {!isNew && (
            <button
              type="button"
              class="btn btn-destructive btn-block"
              onClick={() => void remove()}
            >
              Delete template
            </button>
          )}
        </div>
      </form>
    </BottomSheet>
  );
}
