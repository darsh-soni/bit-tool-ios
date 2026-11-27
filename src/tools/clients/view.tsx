import { useState } from 'preact/hooks';
import {
  BookUser,
  ChevronRight,
  ExternalLink,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Trash,
  TriangleExclamationPoint,
  X,
} from 'lucide-preact';
import { ToolScreen } from '../../app/ToolScreen';
import { useParam } from '../../app/params';
import { navigate } from '../../app/router';
import { recordResult } from '../../app/state';
import { toast } from '../../app/toast';
import { useLive } from '../../app/useLive';
import { db, type ClientCard } from '../../lib/storage';
import { BottomSheet, EmptyState, ExportButton, ResultRow, Row, Section } from '../../ui';
import {
  SAMPLE_CARD,
  cardDoc,
  cleanDraft,
  emptyDraft,
  hostOf,
  mailHref,
  searchCards,
  secretWarnings,
  telHref,
  toDraft,
  validateDraft,
  type CardDraft,
} from './logic';
import './style.css';

type Editing = { id?: number; draft: CardDraft } | null;

function VaultRule() {
  return (
    <div class="card clients-rule" role="note">
      <ShieldCheck size={22} aria-hidden="true" />
      <div>
        <div class="t-headline">Not a vault</div>
        <div class="t-subhead muted">
          Never put passwords, Wi-Fi keys, MFA codes or recovery keys here. Use the password
          manager.
        </div>
      </div>
    </div>
  );
}

export default function ClientsView() {
  const [id] = useParam('id');
  const [editing, setEditing] = useState<Editing>(null);
  const cards = useLive(() => db.clientCards.toArray(), [], null as ClientCard[] | null);
  const n = Number(id);
  const card = id && Number.isInteger(n) && n > 0 ? cards?.find((c) => c.id === n) : undefined;

  const sheet = <CardEditor editing={editing} onClose={() => setEditing(null)} />;
  if (id && cards && card)
    return (
      <CardScreen card={card} onEdit={() => setEditing({ id: card.id, draft: toDraft(card) })}>
        {sheet}
      </CardScreen>
    );
  return (
    <ListScreen
      cards={cards}
      missing={!!id && !!cards && !card}
      onAdd={(draft) => setEditing({ draft })}
    >
      {sheet}
    </ListScreen>
  );
}

function ListScreen({
  cards,
  missing,
  onAdd,
  children,
}: {
  cards: ClientCard[] | null;
  missing: boolean;
  onAdd: (d: CardDraft) => void;
  children: preact.ComponentChildren;
}) {
  const [q, setQ] = useParam('q');
  const list = cards ? searchCards(cards, q) : [];

  return (
    <ToolScreen
      id="clients"
      actionBar={
        <button type="button" class="btn btn-primary" onClick={() => onAdd(emptyDraft())}>
          <Plus size={18} aria-hidden="true" />
          Add client
        </button>
      }
    >
      <VaultRule />
      {missing && (
        <p class="section-footer" role="alert">
          That client card isn't on this phone.
        </p>
      )}
      {cards && cards.length === 0 && (
        <EmptyState
          icon={<BookUser size={44} aria-hidden="true" />}
          title="No client cards"
          text={
            <>
              Keep sites, contacts, key systems and links per client, offline. Cards stay on this
              phone, so make an <a href="#/settings">encrypted backup in Settings</a>.
            </>
          }
          sample="an example card"
          onSample={() => onAdd({ ...SAMPLE_CARD, contacts: [...SAMPLE_CARD.contacts] })}
        />
      )}
      {cards && cards.length > 0 && (
        <>
          <div class="clients-search">
            <label class="visually-hidden" for="clients-q">
              Search client cards
            </label>
            <input
              id="clients-q"
              class="input"
              type="search"
              value={q}
              placeholder="Search name, contact, system…"
              autocomplete="off"
              autocapitalize="off"
              enterKeyHint="search"
              onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)}
            />
          </div>
          <Section
            header={`Clients (${list.length})`}
            footer="Back these up with Settings → Encrypted backup."
          >
            {list.length === 0 && <Row label={`No card matches “${q}”`} />}
            {list.map((c) => (
              <Row
                key={c.id}
                icon={<BookUser size={20} aria-hidden="true" />}
                label={c.name}
                detail={
                  [
                    c.contacts[0]?.name,
                    c.sites?.split('\n')[0],
                    `updated ${new Date(c.updated).toLocaleDateString('en-CA')}`,
                  ]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                href={`#/clients?id=${c.id}`}
                trailing={<ChevronRight size={18} aria-hidden="true" />}
              />
            ))}
          </Section>
        </>
      )}
      {children}
    </ToolScreen>
  );
}

function CardScreen({
  card,
  onEdit,
  children,
}: {
  card: ClientCard;
  onEdit: () => void;
  children: preact.ComponentChildren;
}) {
  const remove = async () => {
    if (!confirm(`Delete the card for “${card.name}”? This can't be undone.`)) return;
    await db.clientCards.delete(card.id!);
    toast('Card deleted');
    navigate('/clients', undefined, { replace: true });
  };
  const warn = secretWarnings(toDraft(card));

  return (
    <ToolScreen
      id="clients"
      actions={
        <button
          type="button"
          class="icon-btn"
          aria-label={`Delete ${card.name}`}
          onClick={() => void remove()}
        >
          <Trash size={22} aria-hidden="true" />
        </button>
      }
      actionBar={
        <>
          <button type="button" class="btn btn-secondary" onClick={onEdit}>
            <Pencil size={18} aria-hidden="true" />
            Edit
          </button>
          <ExportButton doc={() => cardDoc(card)} primary />
        </>
      }
    >
      <Section>
        <Row icon={<List size={20} aria-hidden="true" />} label="All clients" href="#/clients" />
      </Section>
      <h2 class="t-title clients-name">{card.name}</h2>
      {warn.length > 0 && <SecretWarning warnings={warn} />}

      {card.contacts.length > 0 && (
        <Section header="Contacts">
          {card.contacts.map((c, i) => {
            const tel = c.phone ? telHref(c.phone) : null;
            const mail = c.email ? mailHref(c.email) : null;
            return (
              <div key={i} class="clients-contact">
                <ResultRow
                  label={c.role || 'Contact'}
                  value={c.name || c.phone || c.email || ''}
                  mono={false}
                />
                {(tel || mail) && (
                  <div class="clients-contact-actions">
                    {tel && (
                      <a class="btn btn-secondary btn-small" href={tel}>
                        <Phone size={16} aria-hidden="true" />
                        <span class="mono">{c.phone}</span>
                      </a>
                    )}
                    {mail && (
                      <a class="btn btn-secondary btn-small" href={mail}>
                        <Mail size={16} aria-hidden="true" />
                        <span class="clients-email">{c.email}</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </Section>
      )}

      {card.sites && (
        <Section header="Sites">
          {card.sites.split('\n').map((s, i) => (
            <ResultRow key={i} label={`Site ${i + 1}`} value={s} mono={false} />
          ))}
        </Section>
      )}

      {card.systems && (
        <Section header="Key systems">
          {card.systems.split('\n').map((s, i) => (
            <ResultRow key={i} label={`System ${i + 1}`} value={s} mono={false} />
          ))}
        </Section>
      )}

      {card.links.length > 0 && (
        <Section header="Links" footer="Links open in a new tab.">
          {card.links.map((l, i) => (
            <a
              key={i}
              class="row"
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${l.name}, opens ${hostOf(l.url)} in a new tab`}
            >
              <span class="row-main">
                <span>{l.name}</span>
                <span class="t-footnote muted mono">{hostOf(l.url)}</span>
              </span>
              <ExternalLink size={18} class="muted" aria-hidden="true" />
            </a>
          ))}
        </Section>
      )}

      {card.notes && (
        <Section header="Notes">
          <ResultRow label="Notes" value={card.notes} mono={false} />
        </Section>
      )}

      <p class="section-footer">
        Updated {new Date(card.updated).toLocaleString('en-CA')} · stored only on this phone
      </p>
      {children}
    </ToolScreen>
  );
}

function SecretWarning({ warnings }: { warnings: [string, string][] }) {
  return (
    <div class="card clients-warn" role="alert">
      <TriangleExclamationPoint size={20} aria-hidden="true" />
      <div class="t-subhead">
        {warnings.map(([f, h]) => `${f} may contain a ${h}`).join('; ')}. This card is not
        encrypted; move secrets to the password manager.
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  value,
  onInput,
  multiline,
  type = 'text',
  inputMode,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onInput: (v: string) => void;
  multiline?: boolean;
  type?: 'text' | 'tel' | 'email' | 'url';
  inputMode?: 'text' | 'tel' | 'email' | 'url';
  placeholder?: string;
}) {
  const common = {
    id,
    class: 'input',
    value,
    placeholder,
    autocomplete: 'off',
    onInput: (e: Event) => onInput((e.currentTarget as HTMLInputElement).value),
  };
  return (
    <div class="input-row">
      <label class="input-label" for={id}>
        {label}
      </label>
      {multiline ? (
        <textarea {...common} class="input clients-textarea" />
      ) : (
        <input {...common} type={type as 'text'} inputMode={inputMode} autocapitalize="off" />
      )}
    </div>
  );
}

function CardEditor({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  return (
    <BottomSheet
      open={!!editing}
      onClose={onClose}
      title={editing?.id === undefined ? 'Add client' : 'Edit client'}
    >
      {editing && <EditorForm key={editing.id ?? 'new'} editing={editing} onClose={onClose} />}
    </BottomSheet>
  );
}

function EditorForm({ editing, onClose }: { editing: NonNullable<Editing>; onClose: () => void }) {
  const [d, setD] = useState<CardDraft>(editing.draft);
  const [tried, setTried] = useState(false);
  const errs = validateDraft(d);
  const firstErr = errs.name ?? errs.links ?? errs.emails;
  const warn = secretWarnings(d);
  const isNew = editing.id === undefined;
  const set = (p: Partial<CardDraft>) => setD({ ...d, ...p });

  const save = async () => {
    setTried(true);
    if (firstErr) return;
    if (
      warn.length &&
      !confirm(
        `${warn.map(([f, h]) => `${f} may contain a ${h}`).join('\n')}\n\nClient cards are not a vault. Save anyway?`,
      )
    )
      return;
    const clean = cleanDraft(d, Date.now());
    let id = editing.id;
    if (id === undefined) id = await db.clientCards.add(clean);
    else await db.clientCards.put({ ...clean, id });
    void recordResult({
      toolId: 'clients',
      title: clean.name,
      summary: 'Client card',
      href: `#/clients?id=${id}`,
    });
    toast(isNew ? 'Client added' : 'Saved');
    onClose();
    if (isNew) navigate('/clients', { id: String(id) });
  };

  return (
    <form
      class="clients-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <p class="section-footer clients-form-rule">
        <ShieldCheck size={16} aria-hidden="true" /> No passwords or secrets: this is not a vault.
      </p>
      <Section>
        <Field
          id="clients-name"
          label="Client name"
          value={d.name}
          onInput={(name) => set({ name })}
          placeholder="Example Co"
        />
        <Field
          id="clients-sites"
          label="Sites (one per line)"
          value={d.sites ?? ''}
          onInput={(sites) => set({ sites })}
          multiline
          placeholder="Main office: 100 Example St"
        />
      </Section>

      <Section header="Contacts">
        {d.contacts.map((c, i) => {
          const upd = (p: Partial<typeof c>) =>
            set({ contacts: d.contacts.map((x, j) => (j === i ? { ...x, ...p } : x)) });
          return (
            <div key={i} class="clients-sub">
              <div class="clients-sub-head">
                <span class="t-footnote muted">Contact {i + 1}</span>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={`Remove contact ${i + 1}`}
                  onClick={() => set({ contacts: d.contacts.filter((_, j) => j !== i) })}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <Field
                id={`clients-c${i}-name`}
                label="Name"
                value={c.name}
                onInput={(name) => upd({ name })}
              />
              <Field
                id={`clients-c${i}-role`}
                label="Role"
                value={c.role ?? ''}
                onInput={(role) => upd({ role })}
                placeholder="Office manager"
              />
              <Field
                id={`clients-c${i}-phone`}
                label="Phone"
                type="tel"
                inputMode="tel"
                value={c.phone ?? ''}
                onInput={(phone) => upd({ phone })}
                placeholder="+1 555 0100"
              />
              <Field
                id={`clients-c${i}-email`}
                label="Email"
                type="email"
                inputMode="email"
                value={c.email ?? ''}
                onInput={(email) => upd({ email })}
                placeholder="name@example.com"
              />
            </div>
          );
        })}
        <Row
          icon={<Plus size={20} aria-hidden="true" />}
          label="Add contact"
          onClick={() => set({ contacts: [...d.contacts, { name: '' }] })}
        />
      </Section>

      <Section>
        <Field
          id="clients-systems"
          label="Key systems (one per line)"
          value={d.systems ?? ''}
          onInput={(systems) => set({ systems })}
          multiline
          placeholder="Microsoft 365, firewall, NAS backups"
        />
      </Section>

      <Section header="Quick links" footer="Only http:// and https:// links.">
        {d.links.map((l, i) => {
          const upd = (p: Partial<typeof l>) =>
            set({ links: d.links.map((x, j) => (j === i ? { ...x, ...p } : x)) });
          return (
            <div key={i} class="clients-sub">
              <div class="clients-sub-head">
                <span class="t-footnote muted">Link {i + 1}</span>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={`Remove link ${i + 1}`}
                  onClick={() => set({ links: d.links.filter((_, j) => j !== i) })}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <Field
                id={`clients-l${i}-name`}
                label="Name"
                value={l.name}
                onInput={(name) => upd({ name })}
                placeholder="Client portal"
              />
              <Field
                id={`clients-l${i}-url`}
                label="URL"
                type="url"
                inputMode="url"
                value={l.url}
                onInput={(url) => upd({ url })}
                placeholder="https://portal.example.com"
              />
            </div>
          );
        })}
        <Row
          icon={<Plus size={20} aria-hidden="true" />}
          label="Add link"
          onClick={() => set({ links: [...d.links, { name: '', url: '' }] })}
        />
      </Section>

      <Section>
        <Field
          id="clients-notes"
          label="Notes"
          value={d.notes}
          onInput={(notes) => set({ notes })}
          multiline
          placeholder="Parking, access hours, quirks"
        />
      </Section>

      {warn.length > 0 && <SecretWarning warnings={warn} />}
      {tried && firstErr && (
        <p class="section-footer clients-error" role="alert">
          {firstErr}
        </p>
      )}
      <div class="pad">
        <button type="submit" class="btn btn-primary btn-block">
          {isNew ? 'Add client' : 'Save'}
        </button>
      </div>
    </form>
  );
}
