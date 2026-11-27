import { Clock } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'time',
  name: 'Time converter',
  aliases: ['epoch', 'unix time', 'timestamp', 'utc', 'timezone'],
  tab: 'toolbox',
  icon: Clock,
  summary: 'Unix, ISO, Toronto ↔ UTC',
  offline: true,
  phase: 1,
  detects: ['unixtime'],
  order: 4,
  section: 'Converters',
};

export default meta;
