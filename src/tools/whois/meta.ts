import { Earth } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'whois',
  name: 'WHOIS (RDAP)',
  aliases: ['rdap', 'registrar', 'domain expiry', 'registration'],
  tab: 'network',
  icon: Earth,
  summary: 'Registrar, expiry, nameservers',
  offline: false,
  phase: 1,
  detects: ['domain', 'ipv4', 'ipv6'],
  order: 4,
  section: 'Lookups',
};

export default meta;
