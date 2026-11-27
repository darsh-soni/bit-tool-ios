import { ScanLine } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'scan',
  name: 'Scanner',
  aliases: ['barcode', 'qr', 'serial', 'data matrix', 'code 128', 'camera'],
  tab: 'field',
  icon: ScanLine,
  summary: 'Barcodes, QR and Data Matrix, with history',
  offline: true,
  phase: 1,
  detects: [],
  order: 1,
  section: 'Capture',
};

export default meta;
