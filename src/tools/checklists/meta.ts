import { ListChecks } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'checklists',
  name: 'Site checklists',
  aliases: [
    'checklist',
    'site visit',
    'onboarding',
    'offboarding',
    'new workstation',
    'server room',
    'todo',
  ],
  tab: 'field',
  icon: ListChecks,
  summary: 'Site visit, setup and onboarding lists',
  offline: true,
  phase: 2,
  detects: [],
  input: 'id',
  order: 6,
  section: 'On site',
};

export default meta;
