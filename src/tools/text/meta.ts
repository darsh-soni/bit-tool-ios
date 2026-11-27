import { Braces } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'text',
  name: 'JSON & text tools',
  aliases: [
    'json',
    'format json',
    'validate json',
    'minify',
    'diff',
    'compare',
    'case',
    'uppercase',
    'camelcase',
    'snake_case',
    'sort lines',
    'dedupe',
    'word count',
  ],
  tab: 'toolbox',
  icon: Braces,
  summary: 'Format JSON, compare, case, lines, counts',
  offline: true,
  phase: 2,
  detects: [],
  order: 8.7,
  section: 'Text',
};

export default meta;
