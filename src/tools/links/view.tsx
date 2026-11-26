import { useEffect, useState } from 'preact/hooks';
import { ChevronDown, ChevronUp, ExternalLink, Link as LinkIcon, Plus } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { toast } from '../../app/toast';
import { Section, InputRow, EmptyState, BottomSheet, ExportButton } from '../../ui';
import type { ExportDoc } from '../../lib/export';
import { LINK_ICON_NAMES, hostOf, moveItem, validateDraft, type LinkDraft } from './logic';
import { LINK_ICONS, linkIcon } from './icons';
import {
  addLink,
  deleteLink,
  links,
  loadLinks,
  reorderLinks,
  resetLinks,
  updateLink,
} from './store';
import './style.css';

type Editing = { id?: number; draft: LinkDraft } | null;

export default function LinksView() {
  const [editMode, setEditMode] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const list = links.value;

  useEffect(() => {
    loadLinks().catch((e: unknown) => toast(`Couldn't load links: ${String(e)}`, 4000));
  }, []);

  const move = (i: number, d: number) => {
    if (!list) return;
    const next = moveItem(list, i, i + d);
    links.value = next;
    void reorderLinks(next.map((l) => l.id!));
  };

  const reset = async () => {
    if (!confirm('Replace all your links with the five default links?')) return;
    await resetLinks();
    toast('Links reset');
  };

  const doc = (): ExportDoc | null =>
    list && list.length
      ? { title: 'Quick links', results: list.map((l) => [l.name, l.url] as [string, string]) }
      : null;

  return (
    <ToolScreen
      id="links"
      actions={
        list && list.length > 0 ? (
          <button
            type="button"
            class="btn btn-plain btn-small"
            aria-pressed={editMode}
            onClick={() => setEditMode(!editMode)}
          >
            {editMode ? 'Done' : 'Edit'}
          </button>
        ) : undefined
      }
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-primary"
            onClick={() => setEditing({ draft: { name: '', url: '', icon: 'link' } })}
          >
            <Plus size={20} aria-hidden="true" />
            Add link
          </button>
          <ExportButton doc={doc} />
        </>
      }
    >
      {list && list.length === 0 && (
        <EmptyState
          icon={<LinkIcon size={40} aria-hidden="true" />}
          title="No links"
          text="Add the portals you use every day. Links open in a new tab."
          sample="the default links"
          onSample={() => void resetLinks()}
        />
      )}
      {list && list.length > 0 && (
        <Section
          header="Links"
          footer={
            editMode
              ? 'Tap a link to edit or delete it. Use the arrows to reorder.'
              : 'Links open in a new tab. Tap Edit to change or reorder them.'
          }
        >
          {list.map((l, i) => {
            const Icon = linkIcon(l.icon);
            const icon = (
              <span class="row-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
            );
            const text = (
              <span class="row-main">
                <span class="links-name">{l.name}</span>
                <span class="t-footnote muted mono links-host">{hostOf(l.url)}</span>
              </span>
            );
            if (!editMode)
              return (
                <a
                  key={l.id}
                  class="row"
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${l.name}, opens ${hostOf(l.url)} in a new tab`}
                >
                  {icon}
                  {text}
                  <ExternalLink size={18} class="muted" aria-hidden="true" />
                </a>
              );
            return (
              <div key={l.id} class="row links-edit-row">
                <button
                  type="button"
                  class="links-edit-main"
                  aria-label={`Edit ${l.name}`}
                  onClick={() =>
                    setEditing({ id: l.id, draft: { name: l.name, url: l.url, icon: l.icon } })
                  }
                >
                  {icon}
                  {text}
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={`Move ${l.name} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ChevronUp size={22} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={`Move ${l.name} down`}
                  disabled={i === list.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ChevronDown size={22} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </Section>
      )}
      {list && (
        <div class="pad">
          <button type="button" class="btn btn-plain btn-small" onClick={() => void reset()}>
            Reset to defaults
          </button>
        </div>
      )}
      <LinkEditor editing={editing} onClose={() => setEditing(null)} />
    </ToolScreen>
  );
}

function LinkEditor({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const [draft, setDraft] = useState<LinkDraft>({ name: '', url: '' });
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (editing) {
      setDraft(editing.draft);
      setTried(false);
    }
  }, [editing]);
  const errs = validateDraft(draft);
  const isNew = editing?.id === undefined;

  const save = async () => {
    setTried(true);
    if (errs.name || errs.url) return;
    try {
      if (isNew) await addLink(draft);
      else await updateLink(editing!.id!, draft);
      toast(isNew ? 'Link added' : 'Link saved');
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 4000);
    }
  };

  const remove = async () => {
    if (!editing?.id || !confirm(`Delete “${draft.name || 'this link'}”?`)) return;
    await deleteLink(editing.id);
    toast('Link deleted');
    onClose();
  };

  return (
    <BottomSheet open={!!editing} onClose={onClose} title={isNew ? 'Add link' : 'Edit link'}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div class="group" style={{ marginTop: '12px' }}>
          <InputRow
            id="link-name"
            label="Name"
            value={draft.name}
            onInput={(name) => setDraft({ ...draft, name })}
            placeholder="Datto RMM"
            paste={false}
            enterKeyHint="next"
          />
          <InputRow
            id="link-url"
            label="URL"
            type="url"
            inputMode="url"
            value={draft.url}
            onInput={(url) => setDraft({ ...draft, url })}
            placeholder="https://portal.example.com"
            enterKeyHint="done"
            onEnter={() => void save()}
          />
        </div>
        {tried && (errs.name || errs.url) && (
          <p class="section-footer" role="alert" style={{ color: 'var(--fail)' }}>
            {errs.name ?? errs.url}
          </p>
        )}
        <h3 class="section-header" style={{ marginTop: '16px' }}>
          Icon
        </h3>
        <div class="links-icons" role="group" aria-label="Icon">
          {LINK_ICON_NAMES.map((n) => {
            const { icon: Icon, label } = LINK_ICONS[n];
            return (
              <button
                key={n}
                type="button"
                class="links-icon-btn"
                aria-pressed={(draft.icon ?? 'link') === n}
                aria-label={label}
                onClick={() => setDraft({ ...draft, icon: n })}
              >
                <Icon size={22} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <div class="stack" style={{ marginTop: '16px' }}>
          <button type="submit" class="btn btn-primary btn-block">
            {isNew ? 'Add link' : 'Save'}
          </button>
          {!isNew && (
            <button
              type="button"
              class="btn btn-destructive btn-block"
              onClick={() => void remove()}
            >
              Delete link
            </button>
          )}
        </div>
      </form>
    </BottomSheet>
  );
}
