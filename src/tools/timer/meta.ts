import { Timer } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'timer',
  name: 'Ticket timer',
  aliases: ['time entry', 'stopwatch', 'billing', 'hours'],
  tab: 'field',
  icon: Timer,
  summary: 'Time entries by ticket',
  offline: true,
  phase: 1,
  detects: [],
  order: 5,
  section: 'On site',
};

export default meta;
