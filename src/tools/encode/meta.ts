import { Binary } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'encode',
  name: 'Encoders',
  aliases: ['base64', 'url encode', 'decode', 'html entities', 'hex'],
  tab: 'toolbox',
  icon: Binary,
  summary: 'Base64, URL, HTML, hex',
  offline: true,
  phase: 1,
  detects: ['base64', 'urlencoded', 'jwt'],
  order: 3,
  section: 'Converters',
};

export default meta;
