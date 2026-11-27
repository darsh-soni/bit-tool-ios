import { QrCode } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'wifiqr',
  name: 'Wi-Fi QR',
  aliases: ['wifi', 'wireless', 'ssid', 'guest wifi', 'qr code'],
  tab: 'field',
  icon: QrCode,
  summary: 'Read and print Wi-Fi QR codes',
  offline: true,
  phase: 1,
  detects: [],
  order: 3,
  section: 'Capture',
};

export default meta;
