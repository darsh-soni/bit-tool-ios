import { Siren } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'oncall',
  name: 'On-call log',
  aliases: ['incident', 'on call', 'after hours', 'handover', 'outage log', 'pager', 'shift'],
  tab: 'field',
  icon: Siren,
  summary: 'Incident timeline and shift handover',
  offline: true,
  phase: 2,
  detects: [],
  input: 'id',
  order: 8,
  section: 'On site',
};

export default meta;
