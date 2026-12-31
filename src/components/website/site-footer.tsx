import Link from 'next/link';
import { ArrowRight, Lock, Mail, MapPin, Phone } from 'lucide-react';
import { BrandMark } from '@/components/shared/brand-mark';
import { COMPANY_CONTACT, COMPANY_SERVICES } from '@/config/company';
import { siteConfig } from '@/config/site';

export function SiteFooter() {
  const address = COMPANY_CONTACT.address?.trim() ?? '';
  const phone = COMPANY_CONTACT.phone?.trim() ?? '';
  const email = COMPANY_CONTACT.email?.trim() ?? '';
  const hasAnyContact = Boolean(address || phone || email);

  return (
    <footer className="border-t-2 border-brand-gold/60 bg-brand-navy pb-[calc(4.75rem+env(safe-area-inset-bottom))] text-white md:pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          <div className="space-y-5 lg:col-span-4">
            <BrandMark tone="light" />
            <p className="max-w-sm text-sm leading-relaxed text-slate-300">
              {siteConfig.tagline}. {siteConfig.vision}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={siteConfig.routes.requestQuotation}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-gold px-4 text-xs font-bold uppercase tracking-wider text-brand-navy transition-colors hover:bg-amber-400"
              >
                Get a Quote
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
              <Link
                href={siteConfig.routes.portalLogin}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/20 px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:border-white/40 hover:text-white"
              >
                <Lock className="size-3.5" aria-hidden="true" />
                Staff Portal
              </Link>
            </div>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              Navigation
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              {siteConfig.navItems.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="transition-colors hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href={siteConfig.routes.requestQuotation}
                  className="transition-colors hover:text-white"
                >
                  Request a Quotation
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              Core Disciplines
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              {COMPANY_SERVICES.slice(0, 6).map((service) => (
                <li key={service.slug}>
                  <Link
                    href={`${siteConfig.routes.services}#${service.slug}`}
                    className="transition-colors hover:text-white"
                  >
                    {service.title}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href={siteConfig.routes.services}
                  className="inline-flex items-center gap-1 font-medium text-brand-gold transition-colors hover:text-white"
                >
                  Explore all {COMPANY_SERVICES.length} services
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              Start a Project
            </h3>
            {hasAnyContact ? (
              <ul className="mt-4 space-y-3.5 text-sm text-slate-300">
                {address ? (
                  <li className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                    <span className="min-w-0 break-words">{address}</span>
                  </li>
                ) : null}
                {phone ? (
                  <li className="flex items-start gap-2.5">
                    <Phone className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                    <a
                      href={`tel:${phone.replace(/[^+\d]/g, '')}`}
                      className="min-w-0 break-words transition-colors hover:text-white"
                    >
                      {phone}
                    </a>
                  </li>
                ) : null}
                {email ? (
                  <li className="flex items-start gap-2.5">
                    <Mail className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                    <a
                      href={`mailto:${email}`}
                      className="min-w-0 break-words transition-colors hover:text-white"
                    >
                      {email}
                    </a>
                  </li>
                ) : null}
              </ul>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-slate-300">
                <p className="leading-relaxed">
                  Share your drawings, scope, or site location for a structured project review
                  and formal quotation.
                </p>
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-gold transition-colors hover:text-white"
                >
                  Send a direct inquiry
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>
            &copy; {siteConfig.copyrightYear} {siteConfig.name}. All rights reserved.
          </p>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-slate-400/90">
            Construction &middot; Civil Engineering &middot; Project Management
          </p>
        </div>
      </div>
    </footer>
  );
}