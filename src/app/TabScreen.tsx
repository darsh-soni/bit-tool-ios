import { Screen, ToolTile, EmptyState } from '../ui';
import { sectionsInTab, type TabId } from './registry';
import { TABS } from './Chrome';

export function TabScreen({ tab }: { tab: Exclude<TabId, 'home' | 'library'> }) {
  const meta = TABS.find((t) => t.id === tab)!;
  const sections = sectionsInTab(tab);
  const soon = sections.some((s) => s.tools.some((t) => !t.available));
  return (
    <Screen title={meta.label}>
      {sections.length === 0 && <EmptyState title="No tools yet" />}
      {sections.map((s) => (
        <section
          class="section"
          key={s.title}
          aria-labelledby={`sec-${tab}-${s.title.replace(/\W+/g, '-')}`}
        >
          <h2 class="section-header" id={`sec-${tab}-${s.title.replace(/\W+/g, '-')}`}>
            {s.title}
          </h2>
          <div class="tiles">
            {s.tools.map((t) => (
              <ToolTile key={t.id} tool={t} />
            ))}
          </div>
        </section>
      ))}
      {soon && <p class="section-footer">Tiles marked “Soon” are coming in a later release.</p>}
    </Screen>
  );
}
