import { KeyRound } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'password',
  name: 'Password generator',
  aliases: ['password', 'random', 'generate', 'temp password', 'm365 password', 'phonetic'],
  tab: 'toolbox',
  icon: KeyRound,
  summary: 'Strong, phone-friendly passwords',
  offline: true,
  phase: 1,
  detects: [],
  order: 1,
  section: 'Generators',
};

export default meta;
