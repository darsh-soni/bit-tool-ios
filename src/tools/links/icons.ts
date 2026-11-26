import {
  Building,
  Cloud,
  Database,
  FileText,
  Globe,
  KeyRound,
  LifeBuoy,
  Link,
  Mail,
  Monitor,
  Router,
  Server,
  Shield,
  Ticket,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-preact';
import { isIconName, type LinkIconName } from './logic';

export const LINK_ICONS: Record<LinkIconName, { icon: LucideIcon; label: string }> = {
  link: { icon: Link, label: 'Link' },
  globe: { icon: Globe, label: 'Globe' },
  shield: { icon: Shield, label: 'Shield' },
  users: { icon: Users, label: 'Users' },
  mail: { icon: Mail, label: 'Mail' },
  monitor: { icon: Monitor, label: 'Monitor' },
  server: { icon: Server, label: 'Server' },
  cloud: { icon: Cloud, label: 'Cloud' },
  wrench: { icon: Wrench, label: 'Wrench' },
  building: { icon: Building, label: 'Building' },
  key: { icon: KeyRound, label: 'Key' },
  lifebuoy: { icon: LifeBuoy, label: 'Help' },
  ticket: { icon: Ticket, label: 'Ticket' },
  database: { icon: Database, label: 'Database' },
  router: { icon: Router, label: 'Router' },
  file: { icon: FileText, label: 'Document' },
};

export function linkIcon(name: string | undefined): LucideIcon {
  return isIconName(name) ? LINK_ICONS[name].icon : Link;
}
