import { PenLine } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'markup',
  name: 'Photo markup',
  aliases: ['annotate', 'arrow', 'blur', 'redact', 'pixelate', 'screenshot', 'photo', 'draw'],
  tab: 'field',
  icon: PenLine,
  summary: 'Arrows, boxes, text and blur on a photo',
  offline: true,
  phase: 2,
  detects: [],
  order: 7,
  section: 'Capture',
};

export default meta;
