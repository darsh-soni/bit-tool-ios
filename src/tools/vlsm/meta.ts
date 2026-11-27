import { Split } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'vlsm',
  name: 'VLSM planner',
  aliases: ['subnetting', 'variable length subnet', 'subnet plan', 'ip plan', 'vlan plan'],
  tab: 'network',
  icon: Split,
  summary: 'Split a network into sized subnets',
  offline: true,
  phase: 2,
  detects: ['cidr'],
  input: 'net',
  order: 11,
  section: 'Addresses',
};

export default meta;
