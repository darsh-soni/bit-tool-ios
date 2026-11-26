import { useEffect, useState } from 'preact/hooks';
import { Phone, Plus, Search } from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { toast } from '../../app/toast';
import type { ExportDoc, Pairs } from '../../lib/export';
import type { Contact } from '../../lib/storage';
import {
  Section,
  InputRow,
  EmptyState,
  BottomSheet,
  ExportButton,
  CopyIcon,
  useCopied,
} from '../../ui';
import {
  filterContacts,
  normaliseTel,
  telHref,
  telWarning,
  validateContact,
  type ContactDraft,
} from './logic';
import { addContact, deleteContact, listContacts, updateContact } from './store';
import './style.css';

type Editing = { id?: number; draft: ContactDraft } | null;

const SAMPLE: ContactDraft = {
  name: 'Example Help Desk',
  org: 'Example Co',
  phone: '+1 613 555 0100 ext 12',
  notes: 'Fictional 555-01xx number. Replace with your own.',
};

export default function PhoneView() {
  const [s, setS] = useParam('s');
  const [list, setList] = useState<Contact[] | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const reload = () =>
    listContacts().then(setList, (e: unknown) =>
      toast(`Couldn't load contacts: ${String(e)}`, 4000),
    );
  useEffect(() => {
    void reload();
  }, []);

  const shown = list ? filterContacts(list, s) : [];

  const doc = (): ExportDoc | null =>
    shown.length
      ? {
          title: 'Phone directory',
          inputs: s.trim() ? [['Search', s.trim()]] : undefined,
          results: shown.map(
            (c) =>
              [
                c.org ? `${c.name} (${c.org})` : c.name,
                c.notes ? `${c.phone} · ${c.notes}` : c.phone,
              ] as Pairs[number],
          ),
        }
      : null;

  return (
    <ToolScreen
      id="phone"
      actionBar={
        <>
          <button
            type="button"
            class="btn btn-primary"
            onClick={() => setEditing({ draft: { name: '', phone: '' } })}
          >
            <Plus size={20} aria-hidden="true" />
            Add contact
          </button>
          <ExportButton doc={doc} />
        </>
      }
    >
      {list && list.length > 0 && (
        <div class="search" role="search">
          <Search size={18} class="search-icon" aria-hidden="true" />
          <input
            class="input"
            type="search"
            aria-label="Search contacts"
            placeholder="Search name, org, number"
            value={s}
            autocapitalize="off"
            autocorrect="off"
            spellcheck={false}
            enterKeyHint="search"
            onInput={(e) => setS((e.currentTarget as HTMLInputElement).value)}
          />
        </div>
      )}
      {list && list.length === 0 && (
        <EmptyState
          icon={<Phone size={40} aria-hidden="true" />}
          title="No contacts yet"
          text="Add the numbers you call from the field. They stay on this iPhone only."
          sample="an example contact"
          onSample={() => setEditing({ draft: SAMPLE })}
        />
      )}
      {list && list.length > 0 && shown.length === 0 && (
        <EmptyState title="No matches" text={`No contact matches “${s}”.`} />
      )}
      {shown.length > 0 && (
        <Section
          header={s.trim() ? `${shown.length} of ${list!.length}` : 'Contacts'}
          footer="Tap a name to edit. Extensions are dialled after a short pause."
        >
          {shown.map((c) => (
            <ContactRow
              key={c.id}
              c={c}
              onEdit={() =>
                setEditing({
                  id: c.id,
                  draft: { name: c.name, org: c.org, phone: c.phone, notes: c.notes },
                })
              }
            />
          ))}
        </Section>
      )}
      <ContactEditor
        editing={editing}
        onClose={() => setEditing(null)}
        onChanged={() => void reload()}
      />
    </ToolScreen>
  );
}

function ContactRow({ c, onEdit }: { c: Contact; onEdit: () => void }) {
  const [copied, copy] = useCopied();
  const href = telHref(c.phone);
  return (
    <div class={`row phone-row${copied ? ' copied' : ''}`}>
      <button type="button" class="phone-main" onClick={onEdit} aria-label={`Edit ${c.name}`}>
        <span class="phone-name">{c.name}</span>
        {c.org && <span class="t-footnote muted phone-line">{c.org}</span>}
        <span class="mono phone-line">{c.phone}</span>
        {c.notes && <span class="t-footnote muted phone-line">{c.notes}</span>}
      </button>
      <button
        type="button"
        class="icon-btn"
        aria-label={`Copy ${c.name}'s number`}
        onClick={() => void copy(c.phone)}
      >
        <CopyIcon />
      </button>
      {href ? (
        <a class="icon-btn phone-call" href={href} aria-label={`Call ${c.name}`}>
          <Phone size={20} aria-hidden="true" />
        </a>
      ) : (
        <span class="t-footnote muted phone-nocall" title={telWarning(c.phone) ?? undefined}>
          Copy to call
        </span>
      )}
    </div>
  );
}

function ContactEditor({
  editing,
  onClose,
  onChanged,
}: {
  editing: Editing;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [draft, setDraft] = useState<ContactDraft>({ name: '', phone: '' });
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (editing) {
      setDraft(editing.draft);
      setTried(false);
    }
  }, [editing]);
  const errs = validateContact(draft);
  const isNew = editing?.id === undefined;
  const dial = normaliseTel(draft.phone);

  const save = async () => {
    setTried(true);
    if (errs.name || errs.phone) return;
    try {
      if (isNew) await addContact(draft);
      else await updateContact(editing!.id!, draft);
      toast(isNew ? 'Contact added' : 'Contact saved');
      onClose();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 4000);
    }
  };

  const remove = async () => {
    if (!editing?.id || !confirm(`Delete ${draft.name || 'this contact'}?`)) return;
    await deleteContact(editing.id);
    toast('Contact deleted');
    onClose();
    onChanged();
  };

  return (
    <BottomSheet open={!!editing} onClose={onClose} title={isNew ? 'Add contact' : 'Edit contact'}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div class="group" style={{ marginTop: '12px' }}>
          <InputRow
            id="contact-name"
            label="Name"
            value={draft.name}
            onInput={(name) => setDraft({ ...draft, name })}
            paste={false}
            enterKeyHint="next"
          />
          <InputRow
            id="contact-org"
            label="Organization (optional)"
            value={draft.org ?? ''}
            onInput={(org) => setDraft({ ...draft, org })}
            paste={false}
            enterKeyHint="next"
          />
          <InputRow
            id="contact-phone"
            label="Phone"
            inputMode="tel"
            value={draft.phone}
            onInput={(phone) => setDraft({ ...draft, phone })}
            placeholder="+1 613 555 0100 ext 12"
            enterKeyHint="next"
          />
          <InputRow
            id="contact-notes"
            label="Notes (optional)"
            multiline
            value={draft.notes ?? ''}
            onInput={(notes) => setDraft({ ...draft, notes })}
            paste={false}
          />
        </div>
        {tried && (errs.name || errs.phone) ? (
          <p class="section-footer" role="alert" style={{ color: 'var(--fail)' }}>
            {errs.name ?? errs.phone}
          </p>
        ) : (
          <>
            {dial && (
              <p class="section-footer">
                Dials <span class="mono">{dial}</span>. A comma pauses before an extension.
              </p>
            )}
            {telWarning(draft.phone) && (
              <p class="section-footer" style={{ color: 'var(--warn)' }}>
                {telWarning(draft.phone)}
              </p>
            )}
          </>
        )}
        <p class="section-footer">Don't store passwords or door codes in notes.</p>
        <div class="stack" style={{ marginTop: '16px' }}>
          <button type="submit" class="btn btn-primary btn-block">
            {isNew ? 'Add contact' : 'Save'}
          </button>
          {!isNew && (
            <button
              type="button"
              class="btn btn-destructive btn-block"
              onClick={() => void remove()}
            >
              Delete contact
            </button>
          )}
        </div>
      </form>
    </BottomSheet>
  );
}
