import { useMemo, useRef, useState } from 'preact/hooks';
import { useEffect } from 'preact/hooks';
import {
  ClipboardPaste,
  ExternalLink,
  GripVertical,
  Search,
  Settings,
  Star,
  X,
  History,
} from 'lucide-preact';
import { Screen, Section, Row, ToolTile, EmptyState } from '../ui';
import { APP_NAME } from './brand';
import { toolById, toolsInTab } from './registry';
import { favourites, history, reorderFavs, toggleFav, clearRecent, storageError } from './state';
import { InstallCard } from './InstallCard';
import { PasteSheet, usePasteDetect } from './PasteSheet';
import type { SearchHit } from './search';
import { params, setParams } from './router';
import { links, loadLinks } from '../tools/links/store';
import { linkIcon } from '../tools/links/icons';
import { hostOf } from '../tools/links/logic';

export function Home() {
  const paste = usePasteDetect();
  const query = params.value.s ?? '';
  return (
    <Screen
      title={APP_NAME}
      actions={
        <a class="icon-btn" href="#/settings" aria-label="Settings">
          <Settings size={24} aria-hidden="true" />
        </a>
      }
      actionBar={
        <button type="button" class="btn btn-primary" onClick={() => void paste.start()}>
          <ClipboardPaste size={20} aria-hidden="true" />
          Paste & detect
        </button>
      }
    >
      <div class="search" role="search">
        <Search size={18} class="search-icon" aria-hidden="true" />
        <input
          class="input"
          type="search"
          aria-label="Search tools and Library"
          placeholder="Search tools and Library"
          value={query}
          autocapitalize="off"
          autocorrect="off"
          spellcheck={false}
          enterKeyHint="search"
          onInput={(e) =>
            setParams({ s: (e.currentTarget as HTMLInputElement).value || undefined })
          }
        />
      </div>
      {query.trim() ? (
        <SearchResults query={query} />
      ) : (
        <>
          {storageError.value && (
            <p class="section-footer" role="alert">
              On-device storage is unavailable: {storageError.value}
            </p>
          )}
          <InstallCard />
          <RecentTools />
          <Favourites />
          <QuickLinks />
          <Section header="Helpers">
            <div class="tiles" style={{ padding: '12px', background: 'var(--bg)' }}>
              {toolsInTab('home').map((t) => (
                <ToolTile key={t.id} tool={t} />
              ))}
            </div>
          </Section>
          <Recent />
        </>
      )}
      <PasteSheet ctl={paste} />
    </Screen>
  );
}

function SearchResults({ query }: { query: string }) {
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  useEffect(() => {
    let live = true;
    void import('./search').then((m) => live && setHits(m.search(query)));
    return () => {
      live = false;
    };
  }, [query]);
  if (!hits) return null;
  if (hits.length === 0)
    return <EmptyState title="No matches" text={`Nothing matches “${query}”.`} />;
  return (
    <Section header="Results">
      {hits.map((h) => {
        const tool = h.type === 'tool' ? toolById(h.id.slice(5)) : undefined;
        const Icon = tool?.icon;
        return (
          <Row
            key={h.id}
            href={h.href}
            icon={
              Icon && (
                <span class="row-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
              )
            }
            label={h.title}
            detail={
              h.type === 'library'
                ? `Library · ${h.summary}`
                : h.available
                  ? h.summary
                  : `${h.summary} · coming soon`
            }
          />
        );
      })}
    </Section>
  );
}

/** Up to six tools used most recently (from Recent results), as a quick-launch chip row. */
function RecentTools() {
  const ids: string[] = [];
  for (const h of history.value) {
    if (!ids.includes(h.toolId) && toolById(h.toolId)) ids.push(h.toolId);
    if (ids.length === 6) break;
  }
  if (ids.length < 2) return null;
  return (
    <section class="section" aria-labelledby="recent-tools-h">
      <h2 class="section-header" id="recent-tools-h">
        Recently used
      </h2>
      <div class="chips recent-tools">
        {ids.map((id) => {
          const t = toolById(id)!;
          const Icon = t.icon;
          return (
            <a key={id} class="chip recent-tool" href={`#/${id}`}>
              <Icon size={16} aria-hidden="true" />
              {t.name}
            </a>
          );
        })}
      </div>
    </section>
  );
}

function Favourites() {
  const ids = favourites.value.filter((id) => toolById(id));
  const [editing, setEditing] = useState(false);
  const [order, setOrder] = useState(ids);
  const [dragging, setDragging] = useState<string | null>(null);
  const rows = useRef<Map<string, HTMLElement>>(new Map());
  const key = ids.join(',');
  useEffect(() => {
    if (!dragging) setOrder(ids);
  }, [key]);

  const move = (id: string, delta: number) => {
    const i = order.indexOf(id);
    const j = i + delta;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setOrder(next);
    void reorderFavs(next);
  };

  const onPointerDown = (id: string) => (e: PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(id);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    for (const [id, el] of rows.current) {
      if (id === dragging) continue;
      const r = el.getBoundingClientRect();
      if (e.clientY > r.top && e.clientY < r.bottom) {
        const from = order.indexOf(dragging);
        const to = order.indexOf(id);
        const next = [...order];
        next.splice(from, 1);
        next.splice(to, 0, dragging);
        setOrder(next);
        break;
      }
    }
  };
  const onPointerUp = () => {
    if (!dragging) return;
    setDragging(null);
    void reorderFavs(order);
  };

  const list = useMemo(() => order.map((id) => toolById(id)!).filter(Boolean), [order]);

  if (ids.length === 0) {
    return (
      <Section header="Favourites">
        <Row
          icon={<Star size={20} aria-hidden="true" />}
          label="No favourites yet"
          detail="Open any tool and tap the star to pin it here."
        />
      </Section>
    );
  }

  return (
    <section class="section" aria-labelledby="fav-h">
      <div class="sheet-head" style={{ margin: '0 0 2px' }}>
        <h2 class="section-header" id="fav-h" style={{ margin: '0 16px' }}>
          Favourites
        </h2>
        <button type="button" class="btn btn-plain btn-small" onClick={() => setEditing(!editing)}>
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>
      <div class="group">
        {list.map((t) => {
          const Icon = t.icon;
          const icon = (
            <span class="row-icon" aria-hidden="true">
              <Icon size={18} />
            </span>
          );
          if (!editing)
            return (
              <Row key={t.id} href={`#/${t.id}`} icon={icon} label={t.name} detail={t.summary} />
            );
          return (
            <div
              key={t.id}
              class={`row fav-row${dragging === t.id ? ' dragging' : ''}`}
              ref={(el) => {
                if (el) rows.current.set(t.id, el);
                else rows.current.delete(t.id);
              }}
            >
              <button
                type="button"
                class="icon-btn"
                style={{ color: 'var(--fail)' }}
                aria-label={`Remove ${t.name} from favourites`}
                onClick={() => void toggleFav(t.id)}
              >
                <X size={20} aria-hidden="true" />
              </button>
              {icon}
              <span class="row-main">{t.name}</span>
              <button type="button" class="visually-hidden" onClick={() => move(t.id, -1)}>
                Move {t.name} up
              </button>
              <button type="button" class="visually-hidden" onClick={() => move(t.id, 1)}>
                Move {t.name} down
              </button>
              <span
                class="icon-btn drag-handle"
                aria-hidden="true"
                onPointerDown={onPointerDown(t.id)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                <GripVertical size={22} />
              </span>
            </div>
          );
        })}
      </div>
      {editing && <p class="section-footer">Drag the handle to reorder.</p>}
    </section>
  );
}

/** Compact list of the user's Quick links; the full editor lives at #/links. */
function QuickLinks() {
  useEffect(() => {
    loadLinks().catch(() => undefined);
  }, []);
  const list = links.value;
  if (!list) return null;
  return (
    <section class="section" aria-labelledby="links-h">
      <div class="sheet-head" style={{ margin: '0 0 2px' }}>
        <h2 class="section-header" id="links-h" style={{ margin: '0 16px' }}>
          Quick links
        </h2>
        <a class="btn btn-plain btn-small" href="#/links" aria-label="Edit quick links">
          Edit
        </a>
      </div>
      <div class="group">
        {list.length === 0 ? (
          <Row href="#/links" label="No quick links" detail="Tap to add your portals." />
        ) : (
          list.map((l) => {
            const Icon = linkIcon(l.icon);
            return (
              <a
                key={l.id}
                class="row"
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${l.name}, opens ${hostOf(l.url)} in a new tab`}
              >
                <span class="row-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span class="row-main">{l.name}</span>
                <ExternalLink size={16} class="muted" aria-hidden="true" />
              </a>
            );
          })
        )}
      </div>
    </section>
  );
}

function Recent() {
  const items = history.value;
  return (
    <section class="section" aria-labelledby="recent-h">
      <div class="sheet-head" style={{ margin: '0 0 2px' }}>
        <h2 class="section-header" id="recent-h" style={{ margin: '0 16px' }}>
          Recent results
        </h2>
        {items.length > 0 && (
          <button type="button" class="btn btn-plain btn-small" onClick={() => void clearRecent()}>
            Clear
          </button>
        )}
      </div>
      <div class="group">
        {items.length === 0 ? (
          <Row
            icon={<History size={20} aria-hidden="true" />}
            label="Nothing yet"
            detail="Your last 20 results appear here."
          />
        ) : (
          items.map((h) => (
            <Row
              key={h.id}
              href={h.href}
              label={h.title}
              detail={`${h.summary} · ${new Date(h.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}`}
            />
          ))
        )}
      </div>
    </section>
  );
}
