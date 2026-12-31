'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Menu, Video, X } from 'lucide-react';
import { siteConfig } from '@/config/site';

export function GlassHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname?.startsWith(href);

  return (
    <header className="sticky top-0 z-50 px-3 pt-3 sm:px-6">
      <div className="ee-glass-strong mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 rounded-full px-2.5 sm:h-16 sm:px-3.5">
        <Link
          href={siteConfig.routes.home}
          onClick={() => setOpen(false)}
          className="flex min-w-0 items-center gap-2.5"
        >
          <span className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0B1F3A] ring-1 ring-brand-gold/40 sm:size-10">
            <Image
              src="/icons/icon-192.png"
              alt="Eight&Eight"
              width={40}
              height={40}
              className="size-full object-cover"
            />
          </span>
          <span className="flex min-w-0 flex-col leading-none">
            <span className="truncate font-heading text-sm font-bold tracking-tight text-[#0E1318] sm:text-[15px]">
              Eight&amp;Eight
            </span>
            <span className="truncate font-mono text-[8.5px] uppercase tracking-[0.14em] text-slate-500 sm:text-[9px]">
              Construction &amp; Build
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {siteConfig.navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0E1318] text-white'
                    : 'text-slate-700 hover:bg-slate-900/6 hover:text-[#0E1318]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            href={siteConfig.routes.portalLogin}
            className="inline-flex h-9 items-center justify-center rounded-full border border-slate-200/90 bg-white px-3.5 text-xs font-semibold text-[#0E1318] transition-colors hover:bg-slate-50 sm:px-4"
          >
            Sign In
          </Link>

          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200/90 bg-white text-[#0E1318] transition-colors hover:bg-slate-50 md:hidden"
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="ee-glass-strong mx-auto mt-2 max-w-5xl rounded-3xl p-3 md:hidden">
          <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-2">
            {[
              { label: 'Work', href: siteConfig.routes.projects },
              { label: 'Services', href: siteConfig.routes.services },
              { label: 'Enquiries', href: siteConfig.routes.contact },
              { label: 'Video Call', href: siteConfig.routes.bookCall },
              { label: 'About', href: siteConfig.routes.about },
              { label: 'Team', href: siteConfig.routes.team },
              { label: 'Careers', href: siteConfig.routes.careers },
              { label: 'Get Quote', href: siteConfig.routes.requestQuotation },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className={`flex h-11 items-center justify-center rounded-2xl text-xs font-semibold transition-colors ${
                  isActive(link.href)
                    ? 'bg-[#0E1318] text-white'
                    : 'bg-white/75 text-[#0E1318] hover:bg-white'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <Link
            href={siteConfig.routes.bookCall}
            onClick={() => setOpen(false)}
            className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0E1318] text-xs font-bold text-brand-gold"
          >
            <Video className="size-4" aria-hidden="true" />
            Book Video Call
          </Link>
        </div>
      ) : null}
    </header>
  );
}