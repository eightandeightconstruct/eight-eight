import {
  Briefcase,
  Building2,
  ClipboardCheck,
  Compass,
  Droplets,
  Hammer,
  HardHat,
  Landmark,
  Layers,
  Network,
  Paintbrush,
  Route,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ServiceIconKey } from '@/config/company';

const ICON_MAP: Record<ServiceIconKey, LucideIcon> = {
  building: Building2,
  hardhat: HardHat,
  route: Route,
  compass: Compass,
  layers: Layers,
  landmark: Landmark,
  hammer: Hammer,
  clipboard: ClipboardCheck,
  zap: Zap,
  droplets: Droplets,
  paintbrush: Paintbrush,
  briefcase: Briefcase,
  network: Network,
  wrench: Wrench,
};

export function ServiceIcon({
  name,
  className,
}: {
  name: ServiceIconKey;
  className?: string;
}) {
  const Icon = ICON_MAP[name] ?? Building2;
  return <Icon className={className} aria-hidden="true" />;
}