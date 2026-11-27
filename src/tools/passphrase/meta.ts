import { Type } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'passphrase',
  name: 'Passphrase generator',
  aliases: ['diceware', 'words', 'phrase'],
  tab: 'toolbox',
  icon: Type,
  summary: 'EFF word list passphrases',
  offline: true,
  phase: 1,
  detects: [],
  order: 2,
  section: 'Generators',
};

export default meta;
