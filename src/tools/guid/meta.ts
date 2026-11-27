import { Hash } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'guid',
  name: 'GUID',
  aliases: ['uuid', 'object id', 'tenant id'],
  tab: 'toolbox',
  icon: Hash,
  summary: 'Generate and validate GUIDs',
  offline: true,
  phase: 1,
  detects: ['guid'],
  order: 5,
  section: 'Generators',
};

export default meta;
