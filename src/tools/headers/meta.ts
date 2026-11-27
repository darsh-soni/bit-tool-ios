import { MailSearch } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'headers',
  name: 'Email headers',
  aliases: [
    'header analyzer',
    'message headers',
    'received',
    'spf',
    'dkim',
    'dmarc',
    'phishing',
    'scl',
    'delay',
  ],
  tab: 'network',
  icon: MailSearch,
  summary: 'SPF/DKIM/DMARC, hops and delays, M365 spam info',
  offline: true,
  phase: 1,
  detects: ['headers'],
  input: 'q',
  order: 7,
  section: 'Email',
};

export default meta;
