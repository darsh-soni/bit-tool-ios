import { Building } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'tenant',
  name: 'M365 tenant',
  aliases: [
    'microsoft tenant',
    'tenant id',
    'entra',
    'azure ad',
    'office 365',
    'm365',
    'federated',
    'gcc high',
  ],
  tab: 'network',
  icon: Building,
  summary: 'Tenant ID, region and cloud for a domain',
  offline: false,
  phase: 1,
  detects: ['domain', 'email'],
  input: 'd',
  order: 8,
  section: 'Lookups',
};

export default meta;
