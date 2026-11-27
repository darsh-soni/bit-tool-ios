import { Radar } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'propagation',
  name: 'DNS propagation',
  aliases: ['propagation', 'dns check', 'resolvers', 'ttl', 'dns change', 'whatsmydns'],
  tab: 'network',
  icon: Radar,
  summary: 'Same query on Cloudflare, Google, Quad9, AdGuard',
  offline: false,
  phase: 2,
  detects: ['domain'],
  input: 'd',
  order: 10,
  section: 'Lookups',
};

export default meta;
