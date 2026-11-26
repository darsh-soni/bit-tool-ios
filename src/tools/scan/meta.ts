import { ScanLine } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'scan',
  name: 'Scanner',
  aliases: ['barcode', 'qr', 'serial', 'data matrix', 'code 128', 'camera'],
  tab: 'field',
  icon: ScanLine,
  summary: 'Barcodes, QR and Data Matrix',
  offline: true,
  phase: 0,
  detects: [],
  order: 1,
};

export default meta;
