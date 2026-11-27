import { Gauge } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'speed',
  name: 'Speed test',
  aliases: ['bandwidth', 'speedtest', 'internet speed', 'download', 'upload', 'latency', 'jitter'],
  tab: 'network',
  icon: Gauge,
  summary: 'Download, upload, latency, per-site history',
  offline: false,
  phase: 2,
  detects: [],
  input: 'site',
  order: 20,
  section: 'Tests',
};

export default meta;
