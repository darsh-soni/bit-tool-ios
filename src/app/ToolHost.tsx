import { Hourglass, WifiOff, Wifi } from 'lucide-preact';
import { useLazy } from './lazy';
import type { Tool } from './registry';
import { ToolScreen } from './ToolScreen';
import { EmptyState, Section, Row } from '../ui';

export function ToolHost({ tool }: { tool: Tool }) {
  const View = useLazy(tool.load);
  if (!tool.available) return <ComingSoon tool={tool} />;
  if (View instanceof Error) {
    return (
      <ToolScreen id={tool.id}>
        <EmptyState
          title="Couldn't load this tool"
          text={
            navigator.onLine
              ? 'Try again. If it keeps failing, check for updates in Settings.'
              : "It hasn't been cached on this device yet. Open it once while online."
          }
        />
      </ToolScreen>
    );
  }
  if (!View) return <ToolScreen id={tool.id}>{null}</ToolScreen>;
  return <View />;
}

function ComingSoon({ tool }: { tool: Tool }) {
  const Icon = tool.icon;
  return (
    <ToolScreen id={tool.id}>
      <EmptyState
        icon={<Icon size={44} aria-hidden="true" />}
        title={`Arrives in Phase ${tool.phase}`}
        text={tool.summary}
      />
      <Section>
        <Row
          icon={
            tool.offline ? (
              <Wifi size={20} aria-hidden="true" />
            ) : (
              <WifiOff size={20} aria-hidden="true" />
            )
          }
          label={tool.offline ? 'Works offline' : 'Needs a connection (live lookup)'}
        />
        <Row
          icon={<Hourglass size={20} aria-hidden="true" />}
          label="You can already add it to favourites."
        />
      </Section>
    </ToolScreen>
  );
}
