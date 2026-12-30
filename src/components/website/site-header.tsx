'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock, Menu, X } from 'lucide-react';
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
        'text-sm font-medium transition-colors hover:text-brand-navy',
        active
          ? 'text-brand-navy underline decoration-brand-gold decoration-2 underline-offset-8'
          : 'text-muted-foreground'
      )}
    >
      {label}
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
              'rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
              active
                ? 'bg-brand-gold-soft text-brand-navy'
                : 'text-brand-charcoal hover:bg-secondary'
            )}
          >
            {item.label}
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
    <header className="sticky top-0 z-50 border-b border-border/80 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href={siteConfig.routes.home}
          className="flex shrink-0 items-center focus-visible:outline-none"
          onClick={() => setMobileOpen(false)}
        >
          <BrandMark tone="dark" />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 lg:flex">
          <Suspense fallback={<DesktopNavLinksFallback />}>
            <DesktopNavLinksActive />
          </Suspense>
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Link
            href={siteConfig.routes.portalLogin}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-brand-navy transition-colors hover:bg-secondary"
          >
            <Lock className="size-3.5" aria-hidden="true" />
            Portal
          </Link>
          <Link
            href={siteConfig.routes.requestQuotation}
            className="inline-flex h-9 items-center rounded-md bg-brand-navy px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-navy-light"
          >
            Request Quotation
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-md border border-border text-brand-navy lg:hidden"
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
          className="border-t border-border bg-white px-4 py-4 shadow-md lg:hidden"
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
            <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
              <Link
                href={siteConfig.routes.requestQuotation}
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-10 items-center justify-center rounded-md bg-brand-navy px-4 text-sm font-semibold text-white"
              >
                Request Quotation
              </Link>
              <Link
                href={siteConfig.routes.portalLogin}
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-border px-4 text-sm font-medium text-brand-navy"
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