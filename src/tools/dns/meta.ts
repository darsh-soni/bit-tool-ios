import { Server } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'dns',
  name: 'DNS lookup',
  aliases: ['nslookup', 'dig', 'mx', 'txt', 'ptr', 'reverse dns', 'records'],
  tab: 'network',
  icon: Server,
  summary: 'A, MX, TXT, SRV, PTR… with TTLs',
  offline: false,
  phase: 1,
  detects: ['domain', 'ipv4', 'ipv6'],
  input: 'd',
  order: 2,
  section: 'Lookups',
};

export default meta;
