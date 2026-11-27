import { HardDrive } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'bytes',
  name: 'Bytes & transfer time',
  aliases: ['bytes', 'gigabytes', 'mbps', 'transfer', 'bandwidth', 'kib'],
  tab: 'toolbox',
  icon: HardDrive,
  summary: 'KB/KiB… and copy-time estimates',
  offline: true,
  phase: 1,
  detects: [],
  order: 6,
  section: 'Converters',
};

export default meta;
