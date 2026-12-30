import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';
import { BrandMark } from '@/components/shared/brand-mark';
import { COMPANY_CONTACT, COMPANY_SERVICES } from '@/config/company';
import { siteConfig } from '@/config/site';

export function SiteFooter() {
  return (
    <footer className="border-t border-brand-navy-light bg-brand-navy text-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <BrandMark tone="light" />
            <p className="text-sm leading-relaxed text-slate-300">
              {siteConfig.tagline}. {siteConfig.vision}
            </p>
            <Link
              href={siteConfig.routes.portalLogin}
              className="inline-flex items-center rounded-md border border-brand-gold/50 px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-brand-gold transition-colors hover:bg-brand-gold hover:text-brand-navy"
            >
              Staff Portal
            </Link>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-brand-gold">
              Company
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

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-brand-gold">
              Core Services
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
                  className="font-medium text-brand-gold transition-colors hover:text-white"
                >
                  View all {COMPANY_SERVICES.length} services &rarr;
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-brand-gold">
              Contact
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                <span>
                  {COMPANY_CONTACT.address || 'Office address pending update'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                <span>
                  {COMPANY_CONTACT.phone || 'Official phone pending update'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                <span>
                  {COMPANY_CONTACT.email || 'Official email pending update'}
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>
            &copy; {siteConfig.copyrightYear} {siteConfig.name}. All rights reserved.
          </p>
          <p>Public Corporate Website &middot; Internal records require portal authentication.</p>
        </div>
      </div>
    </footer>
  );
}