import { ShieldCheck } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'certs',
  name: 'Certificate lookup',
  aliases: ['ssl', 'tls', 'certificate', 'crt.sh', 'certificate transparency', 'ssl expiry'],
  tab: 'network',
  icon: ShieldCheck,
  summary: 'Issued certificates and expiry (CT logs)',
  offline: false,
  phase: 2,
  detects: ['domain'],
  input: 'd',
  order: 12,
  section: 'Lookups',
};

export default meta;
