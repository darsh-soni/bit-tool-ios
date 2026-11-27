import { Mail } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'mail',
  name: 'Mail & M365 health',
  aliases: [
    'spf',
    'dmarc',
    'dkim',
    'exchange online',
    'office 365',
    'm365',
    'email health',
    'autodiscover',
  ],
  tab: 'network',
  icon: Mail,
  summary: 'MX, SPF, DMARC, DKIM, autodiscover',
  offline: false,
  phase: 1,
  detects: ['domain', 'email'],
  input: 'd',
  order: 3,
  section: 'Email',
};

export default meta;
