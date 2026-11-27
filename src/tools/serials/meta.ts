import { Package } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'serials',
  name: 'Serial capture',
  aliases: ['inventory', 'asset', 'shipment', 'packing', 'serial number', 'box', 'manifest', 'csv'],
  tab: 'field',
  icon: Package,
  summary: 'Batch serials, models and MACs',
  offline: true,
  phase: 1,
  detects: [],
  order: 2,
  section: 'Capture',
};

export default meta;
