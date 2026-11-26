import { Link } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'links',
  name: 'Quick links',
  aliases: ['admin center', 'portal', 'bookmarks', 'entra', 'intune', 'exchange'],
  tab: 'home',
  icon: Link,
  summary: 'Admin centers and portals',
  offline: true,
  phase: 1,
  detects: [],
  order: 1,
};

export default meta;
