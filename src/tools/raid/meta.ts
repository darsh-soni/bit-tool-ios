import { HardDrive } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'raid',
  name: 'RAID calculator',
  aliases: ['raid 5', 'raid 6', 'raid 10', 'storage', 'nas', 'array', 'usable capacity', 'tib'],
  tab: 'toolbox',
  icon: HardDrive,
  summary: 'Usable capacity, TB vs TiB, fault tolerance',
  offline: true,
  phase: 2,
  detects: [],
  input: 's',
  order: 8.5,
  section: 'Calculators',
};

export default meta;
