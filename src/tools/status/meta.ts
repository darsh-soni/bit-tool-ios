import { Activity } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'status',
  name: 'Vendor status',
  aliases: [
    'status page',
    'outage',
    'is it down',
    'cloudflare',
    'github',
    'service health',
    'incident',
  ],
  tab: 'network',
  icon: Activity,
  summary: 'Status pages for the tools BIT uses',
  offline: false,
  phase: 2,
  detects: [],
  order: 12,
  section: 'Tests',
};

export default meta;
