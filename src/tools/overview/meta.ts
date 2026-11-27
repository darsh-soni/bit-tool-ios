import { LayoutDashboard } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'overview',
  name: 'Domain overview',
  aliases: ['domain summary', 'new client', 'domain report', 'domain health', 'onboarding'],
  tab: 'network',
  icon: LayoutDashboard,
  summary: 'DNS, mail health, registrar and M365 tenant at once',
  offline: false,
  phase: 2,
  detects: ['domain', 'email'],
  input: 'd',
  order: 9,
  section: 'Lookups',
};

export default meta;
