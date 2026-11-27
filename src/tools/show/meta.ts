import { Monitor } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'show',
  name: 'Show screen',
  aliases: ['big text', 'display', 'flashlight', 'light', 'present'],
  tab: 'field',
  icon: Monitor,
  summary: 'Big text, kept awake; flashlight',
  offline: true,
  phase: 1,
  detects: [],
  order: 4,
  section: 'On site',
};

export default meta;
