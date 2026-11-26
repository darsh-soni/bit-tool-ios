import type { Tool } from '../app/registry';

export function ToolTile({ tool }: { tool: Tool }) {
  const Icon = tool.icon;
  return (
    <a
      class={`tile${tool.available ? '' : ' soon'}`}
      href={`#/${tool.id}`}
      aria-label={`${tool.name}${tool.available ? '' : ', coming soon'}. ${tool.summary}`}
    >
      <span class="row-icon" aria-hidden="true">
        <Icon size={18} />
      </span>
      <span class="tile-name" aria-hidden="true">
        {tool.name}
      </span>
      <span class="tile-summary" aria-hidden="true">
        {tool.summary}
      </span>
      {!tool.available && (
        <span class="tile-badge" aria-hidden="true">
          Soon
        </span>
      )}
    </a>
  );
}
