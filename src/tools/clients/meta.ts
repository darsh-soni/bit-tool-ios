import { BookUser } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'clients',
  name: 'Client quick cards',
  aliases: ['client', 'customer', 'site', 'contacts', 'key systems', 'notes', 'cards'],
  tab: 'home',
  icon: BookUser,
  summary: 'Sites, contacts, systems and links per client',
  offline: true,
  phase: 2,
  detects: [],
  order: 4,
};

export default meta;
