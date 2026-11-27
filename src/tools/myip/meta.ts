import { Globe } from 'lucide-preact';
import type { ToolMeta } from '../../app/registry';

const meta: ToolMeta = {
  id: 'myip',
  name: 'My connection',
  aliases: ['my ip', 'public ip', 'what is my ip', 'isp', 'asn', 'ipv6 test'],
  tab: 'network',
  icon: Globe,
  summary: 'Public IPv4/IPv6, ISP and ASN',
  offline: false,
  phase: 1,
  detects: [],
  order: 1,
  section: 'Lookups',
};

export default meta;
