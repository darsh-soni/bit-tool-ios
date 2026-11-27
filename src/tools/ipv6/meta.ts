import { Binary } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'ipv6',
  name: 'IPv6 helper',
  aliases: [
    'ipv6',
    'expand',
    'compress',
    'eui-64',
    'eui64',
    'ula',
    'unique local',
    'link-local',
    'ip6.arpa',
    'slaac',
  ],
  tab: 'network',
  icon: Binary,
  summary: 'Expand, type, EUI-64, ULA generator',
  offline: true,
  phase: 2,
  detects: ['ipv6'],
  order: 12,
  section: 'Addresses',
};

export default meta;
