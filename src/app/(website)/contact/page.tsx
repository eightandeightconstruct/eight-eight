import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
} from 'lucide-react';
import { ContactForm } from '@/components/website/contact-form';
import { COMPANY_CONTACT } from '@/config/company';

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Contact Eight&Eight for construction inquiries, site inspections, engineering consultations, and partnerships.',
};

export default function ContactPage() {
  const address = COMPANY_CONTACT.address?.trim() ?? '';
  const phone = COMPANY_CONTACT.phone?.trim() ?? '';
  const email = COMPANY_CONTACT.email?.trim() ?? '';
  const officeHours = COMPANY_CONTACT.officeHours?.trim() ?? '';
  const hasAnyContact = Boolean(address || phone || email || officeHours);

  return (
    <div>
      <section className="relative overflow-hidden bg-brand-navy text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
            Contact Us
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
            Let&rsquo;s discuss your next project.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200/90 sm:text-base">
            Send a direct question, arrange an engineering consultation, or reach our
            operations desk for general correspondence.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="rounded-2xl border border-border bg-white p-6 shadow-xs sm:p-8 lg:col-span-7">
            <h2 className="text-xl font-bold text-brand-navy">Send an Inquiry</h2>
            <p className="mt-1 mb-6 text-sm text-slate-600">
              Complete the short form below and our team will follow up directly.
            </p>
            <ContactForm />
          </div>

          <aside className="space-y-5 lg:col-span-5">
            {hasAnyContact ? (
              <div className="rounded-2xl border border-border bg-white p-6">
                <h2 className="text-lg font-bold text-brand-navy">Direct Channels</h2>
                <div className="mt-4 space-y-4 text-sm">
                  {address ? (
                    <div className="flex items-start gap-3">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="font-semibold text-brand-navy">Office Address</p>
                        <p className="break-words text-slate-600">{address}</p>
                      </div>
                    </div>
                  ) : null}
                  {phone ? (
                    <div className="flex items-start gap-3">
                      <Phone className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="font-semibold text-brand-navy">Phone</p>
                        <a
                          href={`tel:${phone.replace(/[^+\d]/g, '')}`}
                          className="break-words text-slate-600 hover:text-brand-navy"
                        >
                          {phone}
                        </a>
                      </div>
                    </div>
                  ) : null}
                  {email ? (
                    <div className="flex items-start gap-3">
                      <Mail className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="font-semibold text-brand-navy">Email</p>
                        <a
                          href={`mailto:${email}`}
                          className="break-words text-slate-600 hover:text-brand-navy"
                        >
                          {email}
                        </a>
                      </div>
                    </div>
                  ) : null}
                  {officeHours ? (
                    <div className="flex items-start gap-3">
                      <Clock className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="font-semibold text-brand-navy">Office Hours</p>
                        <p className="break-words text-slate-600">{officeHours}</p>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-white p-6">
                <div className="flex items-center gap-2.5">
                  <MessageSquare className="size-5 text-brand-gold" aria-hidden="true" />
                  <h2 className="text-lg font-bold text-brand-navy">
                    Online Inquiry Desk
                  </h2>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Every message submitted here goes straight into our operations desk for
                  review, routing, and direct follow-up.
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-border bg-secondary/45 p-6">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-gold">
                What Happens Next
              </p>
              <ul className="mt-4 space-y-3 text-sm text-brand-charcoal">
                {[
                  'Your inquiry is reviewed by our operations team.',
                  'We reach out to clarify project scope, drawings, or site details.',
                  'When ready, we schedule a site visit or formal quotation review.',
                ].map((step) => (
                  <li key={step} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-brand-gold"
                      aria-hidden="true"
                    />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-brand-navy/10 bg-brand-navy p-6 text-white">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-gold">
                Ready For An Estimate?
              </p>
              <h3 className="mt-1.5 text-lg font-bold text-white">
                Skip straight to a quotation brief.
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Have a location, service category, and project scope in mind? Share them
                for a faster technical review.
              </p>
              <Link
                href="/request-quotation"
                className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-gold px-4 text-sm font-bold text-brand-navy hover:bg-amber-400"
              >
                Request a Quotation
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}