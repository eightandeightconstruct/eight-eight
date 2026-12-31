'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, Home, MessageSquare, Video } from 'lucide-react';
import { siteConfig } from '@/config/site';

const DOCK_ITEMS = [
  { label: 'Home', href: siteConfig.routes.home, icon: Home },
  { label: 'Work', href: siteConfig.routes.projects, icon: Building2 },
  { label: 'Enquire', href: siteConfig.routes.contact, icon: MessageSquare },
  { label: 'Call', href: siteConfig.routes.bookCall, icon: Video },
] as const;

export function MobileGlassDock() {
  const pathname = usePathname();

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 md:hidden"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <nav
        aria-label="Quick navigation"
        className="ee-glass-pill pointer-events-auto mx-auto grid max-w-sm grid-cols-4 gap-1 rounded-full p-1.5"
      >
        {DOCK_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-semibold transition-colors ${
                active
                  ? 'bg-[#0E1318] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-900/5 hover:text-[#0E1318]'
              }`}
            >
              <Icon
                className={`size-4 ${active ? 'text-brand-gold' : ''}`}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}