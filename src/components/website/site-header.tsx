'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Lock, Menu, X } from 'lucide-react';
import { BrandMark } from '@/components/shared/brand-mark';
import { siteConfig } from '@/config/site';
import { cn } from '@/lib/utils';

function DesktopNavLink({
  href,
  label,
  active,
}: {
  href: string;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'relative whitespace-nowrap py-1 text-[13.5px] font-medium tracking-[-0.01em] transition-colors hover:text-brand-navy',
        active ? 'text-brand-navy' : 'text-slate-600'
      )}
    >
      {label}
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-x-0 -bottom-[2px] h-[2px] origin-left rounded-full bg-brand-gold transition-transform duration-200',
          active ? 'scale-x-100' : 'scale-x-0'
        )}
      />
    </Link>
  );
}

function DesktopNavLinksActive() {
  const pathname = usePathname();
  return (
    <>
      {siteConfig.navItems.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <DesktopNavLink
            key={item.href}
            href={item.href}
            label={item.label}
            active={active}
          />
        );
      })}
    </>
  );
}

function DesktopNavLinksFallback() {
  return (
    <>
      {siteConfig.navItems.map((item) => (
        <DesktopNavLink
          key={item.href}
          href={item.href}
          label={item.label}
          active={false}
        />
      ))}
    </>
  );
}

function MobileNavLinks({
  onNavigate,
  pathname,
}: {
  onNavigate: () => void;
  pathname: string | null;
}) {
  return (
    <>
      {siteConfig.navItems.map((item) => {
        const active =
          pathname !== null &&
          (pathname === item.href || pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              'flex min-h-12 items-center justify-between rounded-lg px-3.5 text-[15px] font-medium transition-colors',
              active
                ? 'bg-brand-gold-soft/80 text-brand-navy'
                : 'text-brand-charcoal hover:bg-secondary'
            )}
          >
            <span>{item.label}</span>
            <ArrowRight
              className={cn(
                'size-4',
                active ? 'text-brand-gold' : 'text-slate-300'
              )}
              aria-hidden="true"
            />
          </Link>
        );
      })}
    </>
  );
}

function MobileNavLinksActive({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  return <MobileNavLinks onNavigate={onNavigate} pathname={pathname} />;
}

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border/80 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md supports-[backdrop-filter]:bg-white/88">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:h-[4.5rem] sm:px-6 lg:gap-6 lg:px-8">
        <Link
          href={siteConfig.routes.home}
          className="flex min-w-0 shrink items-center focus-visible:outline-none lg:shrink-0"
          onClick={() => setMobileOpen(false)}
        >
          <BrandMark tone="dark" />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-5 lg:flex xl:gap-7"
        >
          <Suspense fallback={<DesktopNavLinksFallback />}>
            <DesktopNavLinksActive />
          </Suspense>
        </nav>

        <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
          <Link
            href={siteConfig.routes.portalLogin}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium text-slate-500 transition-colors hover:bg-secondary hover:text-brand-navy"
          >
            <Lock className="size-3.5" aria-hidden="true" />
            Staff Portal
          </Link>
          <Link
            href={siteConfig.routes.requestQuotation}
            className="group inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-navy px-4 text-[13.5px] font-semibold text-white shadow-xs transition-colors hover:bg-brand-navy-light xl:px-5"
          >
            Request a Quote
            <ArrowRight
              className="size-3.5 text-brand-gold transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-border text-brand-navy transition-colors hover:bg-secondary lg:hidden"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {mobileOpen ? (
        <div
          id="mobile-nav"
          className="max-h-[calc(100dvh-4rem-env(safe-area-inset-top))] overflow-y-auto border-t border-border bg-white px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl lg:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            <Suspense
              fallback={
                <MobileNavLinks
                  onNavigate={() => setMobileOpen(false)}
                  pathname={null}
                />
              }
            >
              <MobileNavLinksActive onNavigate={() => setMobileOpen(false)} />
            </Suspense>

            <div className="mt-4 flex flex-col gap-2.5 border-t border-border pt-4">
              <Link
                href={siteConfig.routes.requestQuotation}
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-navy px-4 text-sm font-semibold text-white"
              >
                Request a Formal Quotation
                <ArrowRight className="size-4 text-brand-gold" aria-hidden="true" />
              </Link>
              <Link
                href={siteConfig.routes.portalLogin}
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium text-slate-600"
              >
                <Lock className="size-3.5" aria-hidden="true" />
                Staff Portal Login
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}