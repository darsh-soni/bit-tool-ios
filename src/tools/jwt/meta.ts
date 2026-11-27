import { FileKey } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'jwt',
  name: 'JWT decoder',
  aliases: ['jwt', 'token', 'bearer', 'access token', 'id token', 'claims', 'entra token'],
  tab: 'toolbox',
  icon: FileKey,
  summary: 'Decode tokens, explain claims and expiry',
  offline: true,
  phase: 1,
  detects: ['jwt'],
  input: 'q',
  order: 7,
  section: 'Decode and verify',
};

export default meta;
