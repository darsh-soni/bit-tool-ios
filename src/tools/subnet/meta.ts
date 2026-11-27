import { Network } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'subnet',
  name: 'Subnet calculator',
  aliases: ['cidr', 'netmask', 'wildcard', 'ip range', 'ipcalc', 'subnet mask'],
  tab: 'network',
  icon: Network,
  summary: 'CIDR, mask, range, host count',
  offline: true,
  phase: 1,
  detects: ['cidr', 'ipv4'],
  order: 5,
  section: 'Addresses',
};

export default meta;
