import { Cpu } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'mac',
  name: 'MAC lookup',
  aliases: ['oui', 'vendor', 'mac address', 'manufacturer'],
  tab: 'network',
  icon: Cpu,
  summary: 'Vendor (OUI) and format converter',
  offline: true,
  phase: 1,
  detects: ['mac'],
  order: 6,
  section: 'Addresses',
};

export default meta;
