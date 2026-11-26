import type { ComponentChildren } from 'preact';
import { Star } from 'lucide-preact';
import { Screen } from '../ui';
import { toolById } from './registry';
import { favourites, toggleFav } from './state';
import { TABS } from './Chrome';

/** Standard frame for a tool: back to its tab, favourite star, optional action bar. */
export function ToolScreen({
  id,
  children,
  actionBar,
  actions,
}: {
  id: string;
  children: ComponentChildren;
  actionBar?: ComponentChildren;
  actions?: ComponentChildren;
}) {
  const tool = toolById(id);
  const tab = TABS.find((t) => t.id === tool?.tab) ?? TABS[0]!;
  const fav = favourites.value.includes(id);
  return (
    <Screen
      title={tool?.name ?? id}
      back={tab.path}
      backLabel={tab.label}
      actionBar={actionBar}
      actions={
        <>
          {actions}
          <button
            type="button"
            class="icon-btn"
            aria-pressed={fav}
            aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}
            onClick={() => void toggleFav(id)}
          >
            <Star size={22} fill={fav ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        </>
      }
    >
      {children}
    </Screen>
  );
}
