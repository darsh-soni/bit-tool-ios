import { useEffect, useRef, useState } from 'preact/hooks';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  LayoutTemplate,
  List,
  ListChecks,
  Plus,
  Square,
  SquareCheckBig,
  StickyNote,
  Trash,
} from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { navigate } from '../../app/router';
import { recordResult } from '../../app/state';
import { toast } from '../../app/toast';
import { useLive } from '../../app/useLive';
import { db, type Checklist, type ChecklistTemplate } from '../../lib/storage';
import { BottomSheet, EmptyState, ExportButton, InputRow, Row, Section } from '../../ui';
import {
  checklistDoc,
  cleanItems,
  duplicateChecklist,
  moveItem,
  newChecklist,
  progress,
  removeAt,
  setItemNote,
  suggestName,
  toggleItem,
} from './logic';
import {
  addTemplate,
  ensureTemplatesSeeded,
  listTemplates,
  reorderTemplates,
  restoreDefaultTemplates,
} from './store';
import './style.css';

export default function ChecklistsView() {
  const [id] = useParam('id');
  const [view] = useParam('view');
  useEffect(() => {
    ensureTemplatesSeeded().catch((e: unknown) =>
      toast(`Couldn't load templates: ${String(e)}`, 4000),
    );
  }, []);
  if (view === 'templates') return <TemplatesScreen />;
  const n = Number(id);
  return id && Number.isInteger(n) && n > 0 ? <ChecklistScreen key={n} id={n} /> : <ListScreen />;
}

function ProgressBar({ items, label }: { items: Checklist['items']; label?: string }) {
  const p = progress(items);
  return (
    <div class="checklists-progress">
      <div
        class="checklists-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={p.total}
        aria-valuenow={p.done}
        aria-valuetext={`${p.text} done`}
        aria-label={label ?? 'Progress'}
      >
        <span style={{ width: `${p.pct}%` }} class={p.total && p.done === p.total ? 'full' : ''} />
      </div>
      <span class="t-footnote muted mono">{p.text}</span>
    </div>
  );
}

// ---------- List ----------

type Starting = { templateId: number | null } | null;

function ListScreen() {
  const lists = useLive(
    () => db.checklists.orderBy('updated').reverse().toArray(),
    [],
    null as Checklist[] | null,
  );
  const templates = useLive(listTemplates, [], [] as ChecklistTemplate[]);
  const [starting, setStarting] = useState<Starting>(null);

  return (
    <ToolScreen
      id="checklists"
      actionBar={
        <button
          type="button"
          class="btn btn-primary"
          onClick={() => setStarting({ templateId: templates[0]?.id ?? null })}
        >
          <Plus size={18} aria-hidden="true" />
          New checklist
        </button>
      }
    >
      {lists?.length === 0 && (
        <EmptyState
          icon={<ListChecks size={44} aria-hidden="true" />}
          title="No checklists yet"
          text="Start one from a template for a site visit, a new workstation, a room check or onboarding. Everything stays on this phone."
          sample="Site visit"
          onSample={() =>
            setStarting({
              templateId: templates.find((t) => t.name === 'Site visit')?.id ?? null,
            })
          }
        />
      )}
      {lists && lists.length > 0 && (
        <Section header="Checklists">
          {lists.map((c) => {
            const p = progress(c.items);
            return (
              <a key={c.id} class="row" href={`#/checklists?id=${c.id}`}>
                <span class="row-main">
                  <span>{c.name}</span>
                  <span class="t-footnote muted">
                    {p.text}
                    {c.site ? ` · ${c.site}` : ''} ·{' '}
                    {new Date(c.updated).toLocaleDateString('en-CA')}
                  </span>
                  <span class="checklists-mini" aria-hidden="true">
                    <span style={{ width: `${p.pct}%` }} />
                  </span>
                </span>
                <ChevronRight size={18} class="muted" aria-hidden="true" />
              </a>
            );
          })}
        </Section>
      )}
      <Section header="Start from a template">
        {templates.map((t) => (
          <Row
            key={t.id}
            icon={<LayoutTemplate size={20} aria-hidden="true" />}
            label={t.name}
            detail={`${t.items.length} item${t.items.length === 1 ? '' : 's'}`}
            onClick={() => setStarting({ templateId: t.id! })}
          />
        ))}
        <Row
          icon={<Plus size={20} aria-hidden="true" />}
          label="Blank checklist"
          onClick={() => setStarting({ templateId: null })}
        />
        <Row
          icon={<List size={20} aria-hidden="true" />}
          label="Edit templates"
          href="#/checklists?view=templates"
          trailing={<ChevronRight size={18} aria-hidden="true" />}
        />
      </Section>
      <BottomSheet open={!!starting} onClose={() => setStarting(null)} title="New checklist">
        {starting && (
          <StartSheet
            templates={templates}
            initial={starting.templateId}
            onClose={() => setStarting(null)}
          />
        )}
      </BottomSheet>
    </ToolScreen>
  );
}

function StartSheet({
  templates,
  initial,
  onClose,
}: {
  templates: ChecklistTemplate[];
  initial: number | null;
  onClose: () => void;
}) {
  const [tid, setTid] = useState<number | null>(initial);
  const tpl = templates.find((t) => t.id === tid);
  const [name, setName] = useState(suggestName(tpl?.name, Date.now()));
  const [touched, setTouched] = useState(false);
  const [site, setSite] = useState('');

  const pick = (id: number | null) => {
    setTid(id);
    if (!touched) setName(suggestName(templates.find((t) => t.id === id)?.name, Date.now()));
  };

  const start = async () => {
    const c = newChecklist({ name, site, template: tpl }, Date.now());
    const id = await db.checklists.add(c);
    void recordResult({
      toolId: 'checklists',
      title: c.name,
      summary: `Checklist${c.site ? ` · ${c.site}` : ''}`,
      href: `#/checklists?id=${id}`,
    });
    onClose();
    navigate('/checklists', { id: String(id) });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void start();
      }}
    >
      <h3 class="section-header checklists-sheet-h">Template</h3>
      <div class="chips checklists-chips" role="group" aria-label="Template">
        {templates.map((t) => (
          <button
            key={t.id}
            type="button"
            class="chip"
            aria-pressed={tid === t.id}
            onClick={() => pick(t.id!)}
          >
            {t.name}
          </button>
        ))}
        <button type="button" class="chip" aria-pressed={tid === null} onClick={() => pick(null)}>
          Blank
        </button>
      </div>
      <div class="group checklists-sheet-group">
        <InputRow
          id="checklists-new-name"
          label="Name"
          value={name}
          onInput={(v) => {
            setTouched(true);
            setName(v);
          }}
          paste={false}
          enterKeyHint="next"
        />
        <InputRow
          id="checklists-new-site"
          label="Site or ticket (optional)"
          value={site}
          onInput={setSite}
          placeholder="Main office · #12345"
          enterKeyHint="go"
          onEnter={() => void start()}
        />
      </div>
      <div class="pad">
        <button type="submit" class="btn btn-primary btn-block">
          Start checklist{tpl ? ` (${tpl.items.length} items)` : ''}
        </button>
      </div>
    </form>
  );
}

// ---------- One checklist ----------

function ChecklistScreen({ id }: { id: number }) {
  const c = useLive(
    async () => (await db.checklists.get(id)) ?? null,
    [id],
    undefined as Checklist | null | undefined,
  );
  if (c === undefined) return <ToolScreen id="checklists">{null}</ToolScreen>;
  if (c === null)
    return (
      <ToolScreen id="checklists">
        <EmptyState
          icon={<ListChecks size={44} aria-hidden="true" />}
          title="Checklist not found"
          text="It may have been deleted on this phone."
        />
        <Section>
          <Row
            icon={<List size={20} aria-hidden="true" />}
            label="All checklists"
            href="#/checklists"
          />
        </Section>
      </ToolScreen>
    );
  return <ChecklistEditor c={c} />;
}

function ChecklistEditor({ c }: { c: Checklist }) {
  const id = c.id!;
  const [name, setName] = useState(c.name);
  const [site, setSite] = useState(c.site ?? '');
  const [notes, setNotes] = useState(c.notes);
  const [noteOpen, setNoteOpen] = useState<number | null>(null);
  const [newItem, setNewItem] = useState('');
  const addRef = useRef<HTMLInputElement>(null);

  const patch = (p: Partial<Checklist>) =>
    void db.checklists.update(id, { ...p, updated: Date.now() });

  const duplicate = async () => {
    const nid = await db.checklists.add(duplicateChecklist(c, Date.now()));
    toast('Duplicated with ticks cleared');
    navigate('/checklists', { id: String(nid) }, { replace: true });
  };

  const remove = async () => {
    if (!confirm(`Delete “${c.name}”? This can't be undone.`)) return;
    await db.checklists.delete(id);
    toast('Checklist deleted');
    navigate('/checklists', undefined, { replace: true });
  };

  const addItem = () => {
    const [text] = cleanItems([newItem]);
    if (!text) {
      addRef.current?.focus();
      return;
    }
    patch({ items: [...c.items, { text, done: false }] });
    setNewItem('');
    addRef.current?.focus();
  };

  const p = progress(c.items);

  return (
    <ToolScreen
      id="checklists"
      actions={
        <>
          <button
            type="button"
            class="icon-btn"
            aria-label="Duplicate this checklist"
            onClick={() => void duplicate()}
          >
            <Copy size={22} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Delete this checklist"
            onClick={() => void remove()}
          >
            <Trash size={22} aria-hidden="true" />
          </button>
        </>
      }
      actionBar={<ExportButton doc={() => checklistDoc(c)} primary label="Copy checklist" />}
    >
      <Section>
        <Row
          icon={<List size={20} aria-hidden="true" />}
          label="All checklists"
          href="#/checklists"
        />
        <InputRow
          id="checklists-name"
          label="Name"
          value={name}
          onInput={(v) => {
            setName(v);
            patch({ name: v.trim() || 'Checklist' });
          }}
          paste={false}
          enterKeyHint="done"
        />
        <InputRow
          id="checklists-site"
          label="Site or ticket"
          value={site}
          onInput={(v) => {
            setSite(v);
            patch({ site: v.trim() || undefined });
          }}
          placeholder="Main office · #12345"
          enterKeyHint="done"
        />
      </Section>

      <div class="pad">
        <ProgressBar items={c.items} />
      </div>

      <Section
        header={`Items · ${p.text}`}
        footer="Tap an item to tick it. The note button adds a note to that item."
      >
        {c.items.length === 0 && <Row label="No items yet. Add one below." />}
        {c.items.map((it, i) => (
          <div key={i} class={`checklists-item${it.done ? ' done' : ''}`}>
            <div class="row checklists-item-row">
              <button
                type="button"
                class="checklists-tick"
                role="checkbox"
                aria-checked={it.done}
                onClick={() => patch({ items: toggleItem(c.items, i) })}
              >
                {it.done ? (
                  <SquareCheckBig size={28} class="checklists-box on" aria-hidden="true" />
                ) : (
                  <Square size={28} class="checklists-box" aria-hidden="true" />
                )}
                <span class="checklists-text">
                  <span>{it.text}</span>
                  {it.note && noteOpen !== i && (
                    <span class="t-footnote muted checklists-note-preview">{it.note}</span>
                  )}
                </span>
              </button>
              <button
                type="button"
                class="icon-btn"
                aria-expanded={noteOpen === i}
                aria-label={`${it.note ? 'Edit' : 'Add'} note for ${it.text}`}
                onClick={() => setNoteOpen(noteOpen === i ? null : i)}
              >
                <StickyNote
                  size={20}
                  aria-hidden="true"
                  fill={it.note ? 'currentColor' : 'none'}
                  fill-opacity={0.2}
                />
              </button>
            </div>
            {noteOpen === i && (
              <ItemNote
                key={i}
                text={it.text}
                note={it.note ?? ''}
                onChange={(v) => patch({ items: setItemNote(c.items, i, v) })}
                onRemove={() => {
                  if (!confirm(`Remove “${it.text}” from this checklist?`)) return;
                  setNoteOpen(null);
                  patch({ items: removeAt(c.items, i) });
                }}
                onDone={() => setNoteOpen(null)}
              />
            )}
          </div>
        ))}
        <div class="input-row">
          <label class="input-label" for="checklists-add">
            Add an item
          </label>
          <div class="input-wrap">
            <input
              ref={addRef}
              id="checklists-add"
              class="input"
              value={newItem}
              placeholder="Check printer queue"
              enterKeyHint="done"
              autocomplete="off"
              onInput={(e) => setNewItem((e.currentTarget as HTMLInputElement).value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addItem();
                }
              }}
            />
            <button
              type="button"
              class="btn btn-secondary btn-small"
              aria-label="Add item"
              onClick={addItem}
            >
              <Plus size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
      </Section>

      <Section header="Notes" footer="Included at the end of the exported note.">
        <div class="input-row">
          <label class="visually-hidden" for="checklists-notes">
            Overall notes
          </label>
          <textarea
            id="checklists-notes"
            class="input checklists-notes"
            value={notes}
            placeholder="Anything the next tech should know"
            onInput={(e) => {
              const v = (e.currentTarget as HTMLTextAreaElement).value;
              setNotes(v);
              patch({ notes: v });
            }}
          />
        </div>
      </Section>
    </ToolScreen>
  );
}

function ItemNote({
  text,
  note,
  onChange,
  onRemove,
  onDone,
}: {
  text: string;
  note: string;
  onChange: (v: string) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const [v, setV] = useState(note);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div class="checklists-note">
      <label class="visually-hidden" for="checklists-item-note">
        Note for {text}
      </label>
      <textarea
        ref={ref}
        id="checklists-item-note"
        class="input"
        value={v}
        placeholder="Note for this item"
        onInput={(e) => {
          const x = (e.currentTarget as HTMLTextAreaElement).value;
          setV(x);
          onChange(x);
        }}
      />
      <div class="checklists-note-actions">
        <button type="button" class="btn btn-plain btn-small" onClick={onRemove}>
          <Trash size={16} aria-hidden="true" />
          Remove item
        </button>
        <button type="button" class="btn btn-secondary btn-small" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

// ---------- Templates ----------

function TemplatesScreen() {
  const templates = useLive(listTemplates, [], null as ChecklistTemplate[] | null);
  const [editing, setEditing] = useState<number | null>(null);
  const list = templates ?? [];
  const current = list.find((t) => t.id === editing) ?? null;

  const move = (i: number, d: number) => {
    const next = moveItem(list, i, i + d);
    void reorderTemplates(next.map((t) => t.id!));
  };

  const create = async () => {
    const id = await addTemplate('New template');
    setEditing(id);
  };

  const restore = async () => {
    const n = await restoreDefaultTemplates();
    toast(n ? `Restored ${n} template${n === 1 ? '' : 's'}` : 'All default templates are here');
  };

  return (
    <ToolScreen
      id="checklists"
      actionBar={
        <button type="button" class="btn btn-primary" onClick={() => void create()}>
          <Plus size={18} aria-hidden="true" />
          New template
        </button>
      }
    >
      <Section>
        <Row
          icon={<List size={20} aria-hidden="true" />}
          label="All checklists"
          href="#/checklists"
        />
      </Section>
      {templates?.length === 0 && (
        <EmptyState
          icon={<LayoutTemplate size={44} aria-hidden="true" />}
          title="No templates"
          text="Templates are the starting items for a checklist."
          sample="the default templates"
          onSample={() => void restore()}
        />
      )}
      {list.length > 0 && (
        <Section
          header="Templates"
          footer="Changes apply to new checklists; ones already started keep their items."
        >
          {list.map((t, i) => (
            <div key={t.id} class="row checklists-tpl-row">
              <button
                type="button"
                class="checklists-tpl-main"
                aria-label={`Edit ${t.name}`}
                onClick={() => setEditing(t.id!)}
              >
                <span class="row-main">
                  <span>{t.name}</span>
                  <span class="t-footnote muted">
                    {t.items.length} item{t.items.length === 1 ? '' : 's'}
                  </span>
                </span>
              </button>
              <button
                type="button"
                class="icon-btn"
                aria-label={`Move ${t.name} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ChevronUp size={22} aria-hidden="true" />
              </button>
              <button
                type="button"
                class="icon-btn"
                aria-label={`Move ${t.name} down`}
                disabled={i === list.length - 1}
                onClick={() => move(i, 1)}
              >
                <ChevronDown size={22} aria-hidden="true" />
              </button>
            </div>
          ))}
        </Section>
      )}
      {templates && (
        <div class="pad">
          <button type="button" class="btn btn-plain btn-small" onClick={() => void restore()}>
            Restore default templates
          </button>
        </div>
      )}
      <BottomSheet
        open={!!current}
        onClose={() => setEditing(null)}
        title={current ? `Edit ${current.name}` : 'Template'}
      >
        {current && (
          <TemplateEditor key={current.id} t={current} onClose={() => setEditing(null)} />
        )}
      </BottomSheet>
    </ToolScreen>
  );
}

function TemplateEditor({ t, onClose }: { t: ChecklistTemplate; onClose: () => void }) {
  const [name, setName] = useState(t.name);
  const [items, setItems] = useState<string[]>(t.items);
  const [newItem, setNewItem] = useState('');
  const addRef = useRef<HTMLInputElement>(null);

  const add = () => {
    // Pasting several lines adds one item per line.
    const lines = cleanItems(newItem.split(/\r?\n/));
    if (lines.length) setItems([...items, ...lines]);
    setNewItem('');
    addRef.current?.focus();
  };

  const save = async () => {
    await db.checklistTemplates.update(t.id!, {
      name: name.trim() || 'Template',
      items: cleanItems(items),
    });
    toast('Template saved');
    onClose();
  };

  const remove = async () => {
    if (!confirm(`Delete the template “${t.name}”? Checklists already started are kept.`)) return;
    await db.checklistTemplates.delete(t.id!);
    toast('Template deleted');
    onClose();
  };

  return (
    <>
      <div class="checklists-sheet-top">
        <button type="button" class="btn btn-destructive btn-small" onClick={() => void remove()}>
          <Trash size={18} aria-hidden="true" />
          Delete template
        </button>
      </div>
      <Section>
        <InputRow
          id="checklists-tpl-name"
          label="Template name"
          value={name}
          onInput={setName}
          paste={false}
          enterKeyHint="done"
        />
      </Section>
      <Section header={`Items (${items.length})`}>
        {items.map((it, i) => (
          <div key={`${i}-${it}`} class="row checklists-tpl-item">
            <span class="row-main">{it}</span>
            <button
              type="button"
              class="icon-btn"
              aria-label={`Move “${it}” up`}
              disabled={i === 0}
              onClick={() => setItems(moveItem(items, i, i - 1))}
            >
              <ChevronUp size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              class="icon-btn"
              aria-label={`Move “${it}” down`}
              disabled={i === items.length - 1}
              onClick={() => setItems(moveItem(items, i, i + 1))}
            >
              <ChevronDown size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              class="icon-btn"
              aria-label={`Remove “${it}”`}
              onClick={() => setItems(removeAt(items, i))}
            >
              <Trash size={20} aria-hidden="true" />
            </button>
          </div>
        ))}
        <div class="input-row">
          <label class="input-label" for="checklists-tpl-add">
            Add an item
          </label>
          <div class="input-wrap">
            <input
              ref={addRef}
              id="checklists-tpl-add"
              class="input"
              value={newItem}
              placeholder="Check UPS"
              enterKeyHint="done"
              autocomplete="off"
              onInput={(e) => setNewItem((e.currentTarget as HTMLInputElement).value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <button
              type="button"
              class="btn btn-secondary btn-small"
              aria-label="Add item"
              onClick={add}
            >
              <Plus size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
      </Section>
      <div class="pad">
        <button type="button" class="btn btn-primary btn-block" onClick={() => void save()}>
          Save template
        </button>
      </div>
    </>
  );
}
