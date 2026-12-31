import Link from 'next/link';
import { ArrowRight, MessageSquare, Phone } from 'lucide-react';
import { DM_Sans, IBM_Plex_Mono, Space_Grotesk } from 'next/font/google';
import { SiteFooter } from '@/components/website/site-footer';
import { SiteHeader } from '@/components/website/site-header';
import { COMPANY_CONTACT } from '@/config/company';
import { siteConfig } from '@/config/site';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export default function WebsiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const phone = COMPANY_CONTACT.phone?.trim() ?? '';
  const telHref = phone ? `tel:${phone.replace(/[^+\d]/g, '')}` : null;

  return (
    <div
      className={`${spaceGrotesk.variable} ${dmSans.variable} ${ibmPlexMono.variable} public-site flex min-h-dvh flex-col bg-white text-brand-charcoal`}
    >
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />

      {/* Mobile sticky quote conversion bar (sits below header drawer z-50) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-navy/10 bg-white/95 px-3 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(11,31,58,0.08)] backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-lg items-center gap-2.5">
          {telHref ? (
            <a
              href={telHref}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-brand-navy/20 bg-white px-3 text-sm font-semibold text-brand-navy transition-colors active:bg-secondary"
            >
              <Phone className="size-4 text-brand-gold" aria-hidden="true" />
              Call Us
            </a>
          ) : (
            <Link
              href="/contact"
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-brand-navy/20 bg-white px-3 text-sm font-semibold text-brand-navy transition-colors active:bg-secondary"
            >
              <MessageSquare className="size-4 text-brand-gold" aria-hidden="true" />
              Contact
            </Link>
          )}
          <Link
            href={siteConfig.routes.requestQuotation}
            className="inline-flex h-11 flex-[1.45] items-center justify-center gap-1.5 rounded-lg bg-brand-navy px-4 text-sm font-semibold text-white transition-colors active:bg-brand-navy-light"
          >
            Request Quote
            <ArrowRight className="size-4 text-brand-gold" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}