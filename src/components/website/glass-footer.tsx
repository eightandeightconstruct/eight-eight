import Link from 'next/link';
import Image from 'next/image';
import { Mail, MapPin, Phone } from 'lucide-react';
import { COMPANY_CONTACT } from '@/config/company';
import { siteConfig } from '@/config/site';

export function GlassFooter() {
  const phone = COMPANY_CONTACT.phone?.trim() ?? '';
  const email = COMPANY_CONTACT.email?.trim() ?? '';
  const address = COMPANY_CONTACT.address?.trim() ?? '';
  const hasContact = Boolean(phone || email || address);

  return (
    <footer className="px-3 pt-10 pb-24 sm:px-6 md:pb-10">
      <div className="ee-glass mx-auto max-w-5xl rounded-[1.75rem] p-6 sm:p-8">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <div className="flex items-center gap-2.5">
              <span className="relative flex size-9 shrink-0 overflow-hidden rounded-full bg-[#0B1F3A] ring-1 ring-brand-gold/40">
                <Image
                  src="/icons/icon-192.png"
                  alt="Eight&Eight"
                  width={36}
                  height={36}
                  className="size-full object-cover"
                />
              </span>
              <div>
                <p className="font-heading text-sm font-bold text-[#0E1318]">
                  Eight&amp;Eight
                </p>
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
                  {siteConfig.shortTagline}
                </p>
              </div>
            </div>
            {hasContact ? (
              <div className="space-y-1.5 pt-1 text-xs text-slate-600">
                {phone ? (
                  <a
                    href={`tel:${phone.replace(/[^+\d]/g, '')}`}
                    className="flex items-center gap-2 hover:text-[#0E1318]"
                  >
                    <Phone className="size-3.5 text-[#9A7210]" aria-hidden="true" />
                    <span>{phone}</span>
                  </a>
                ) : null}
                {email ? (
                  <a
                    href={`mailto:${email}`}
                    className="flex items-center gap-2 hover:text-[#0E1318]"
                  >
                    <Mail className="size-3.5 text-[#9A7210]" aria-hidden="true" />
                    <span>{email}</span>
                  </a>
                ) : null}
                {address ? (
                  <p className="flex items-center gap-2">
                    <MapPin className="size-3.5 shrink-0 text-[#9A7210]" aria-hidden="true" />
                    <span>{address}</span>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-6 text-xs md:col-span-7">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Explore
              </p>
              <ul className="mt-3 space-y-2 text-slate-700">
                <li>
                  <Link href={siteConfig.routes.projects} className="hover:text-[#0E1318]">
                    Projects &amp; Gallery
                  </Link>
                </li>
                <li>
                  <Link href={siteConfig.routes.services} className="hover:text-[#0E1318]">
                    All Services
                  </Link>
                </li>
                <li>
                  <Link href={siteConfig.routes.about} className="hover:text-[#0E1318]">
                    About
                  </Link>
                </li>
                <li>
                  <Link href={siteConfig.routes.team} className="hover:text-[#0E1318]">
                    Team
                  </Link>
                </li>
                <li>
                  <Link href={siteConfig.routes.careers} className="hover:text-[#0E1318]">
                    Careers
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Connect
              </p>
              <ul className="mt-3 space-y-2 text-slate-700">
                <li>
                  <Link href={siteConfig.routes.contact} className="hover:text-[#0E1318]">
                    Enquiries
                  </Link>
                </li>
                <li>
                  <Link href={siteConfig.routes.bookCall} className="hover:text-[#0E1318]">
                    Video Call Appointment
                  </Link>
                </li>
                <li>
                  <Link href={siteConfig.routes.requestQuotation} className="hover:text-[#0E1318]">
                    Request Quotation
                  </Link>
                </li>
                <li>
                  <Link href={siteConfig.routes.portalLogin} className="hover:text-[#0E1318]">
                    Staff Portal
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-2 border-t border-slate-200/80 pt-4 text-[11px] text-slate-500 sm:flex-row sm:items-center">
          <span>
            &copy; {siteConfig.copyrightYear} {siteConfig.name}. All rights reserved.
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
            Design &middot; Build &middot; Oversee
          </span>
        </div>
      </div>
    </footer>
  );
}