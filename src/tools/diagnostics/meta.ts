import { Stethoscope } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'diagnostics',
  name: 'Diagnostics',
  aliases: ['diagnostics', 'debug', 'api test', 'cors', 'status', 'device info'],
  tab: 'toolbox',
  icon: Stethoscope,
  summary: 'Check every live service from this phone',
  offline: true,
  phase: 0,
  detects: [],
  order: 9,
  section: 'App',
};

export default meta;
