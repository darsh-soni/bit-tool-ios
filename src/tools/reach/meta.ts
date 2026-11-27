import { Waypoints } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'reach',
  name: 'Reachability test',
  aliases: [
    'allowlist',
    'whitelist',
    'firewall test',
    'connectivity',
    'm365 endpoints',
    'teams',
    'datto rmm',
    'addigy',
    'inky',
  ],
  tab: 'network',
  icon: Waypoints,
  summary: 'HTTPS reachability for M365, Teams, RMM hosts',
  offline: false,
  phase: 2,
  detects: [],
  input: 'list',
  order: 11,
  section: 'Tests',
};

export default meta;
