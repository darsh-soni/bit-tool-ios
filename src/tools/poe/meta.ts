import { Plug } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'poe',
  name: 'PoE budget',
  aliases: [
    'power over ethernet',
    'poe+',
    'poe++',
    '802.3af',
    '802.3at',
    '802.3bt',
    'watts',
    'switch power',
  ],
  tab: 'toolbox',
  icon: Plug,
  summary: 'Switch budget vs devices, headroom',
  offline: true,
  phase: 2,
  detects: [],
  input: 'b',
  order: 8.6,
  section: 'Calculators',
};

export default meta;
