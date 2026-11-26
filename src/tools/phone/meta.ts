import { Phone } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'phone',
  name: 'Phone directory',
  aliases: ['contacts', 'call', 'directory', 'phone numbers'],
  tab: 'home',
  icon: Phone,
  summary: 'Your contacts with tap-to-call',
  offline: true,
  phase: 1,
  detects: [],
  order: 3,
};

export default meta;
