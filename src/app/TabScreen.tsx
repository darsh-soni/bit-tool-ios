import { Screen, ToolTile, EmptyState } from '../ui';
import { toolsInTab, type TabId } from './registry';
import { TABS } from './Chrome';

export function TabScreen({ tab }: { tab: Exclude<TabId, 'home' | 'library'> }) {
  const meta = TABS.find((t) => t.id === tab)!;
  const tools = toolsInTab(tab);
  const soon = tools.some((t) => !t.available);
  return (
    <Screen title={meta.label}>
      {tools.length === 0 ? (
        <EmptyState title="No tools yet" />
      ) : (
        <div class="tiles" style={{ marginTop: '8px' }}>
          {tools.map((t) => (
            <ToolTile key={t.id} tool={t} />
          ))}
        </div>
      )}
      {soon && <p class="section-footer">Tiles marked “Soon” arrive in Phase 1.</p>}
    </Screen>
  );
}
