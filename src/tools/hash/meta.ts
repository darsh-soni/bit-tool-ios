import { FingerprintPattern } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'hash',
  name: 'Hash',
  aliases: ['checksum', 'md5', 'sha1', 'sha256', 'sha-256', 'sha512', 'digest', 'verify download'],
  tab: 'toolbox',
  icon: FingerprintPattern,
  summary: 'MD5 and SHA checksums for text and files',
  offline: true,
  phase: 1,
  detects: [],
  input: 'q',
  order: 8,
  section: 'Decode and verify',
};

export default meta;
