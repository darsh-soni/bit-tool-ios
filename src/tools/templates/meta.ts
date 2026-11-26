import { MessageSquareText } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'templates',
  name: 'Message templates',
  aliases: ['templates', 'email', 'message', 'eta', 'phishing'],
  tab: 'home',
  icon: MessageSquareText,
  summary: 'Fill-in-the-blanks messages',
  offline: true,
  phase: 1,
  detects: [],
  order: 2,
};

export default meta;
