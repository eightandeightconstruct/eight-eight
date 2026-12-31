import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  ShieldCheck,
} from 'lucide-react';
import { QuotationForm } from '@/components/website/quotation-form';
import { COMPANY_SERVICES } from '@/config/company';

export const metadata: Metadata = {
  title: 'Request a Quotation',
  description:
    'Submit your construction or engineering project scope to request a structured quotation from Eight&Eight.',
};

async function QuotationFormWithPreset({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const params = await searchParams;
  const slug = typeof params.service === 'string' ? params.service : undefined;
  const matched = slug
    ? COMPANY_SERVICES.find((service) => service.slug === slug)?.title
    : undefined;

  return <QuotationForm key={matched ?? 'default'} initialService={matched} />;
}

export default function RequestQuotationPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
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
            Project Estimate
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
            Request a Formal Quotation
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200/90 sm:text-base">
            Tell us about your site, service needs, and target timeline. We review every
            brief carefully and prepare a clear, structured path forward.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="rounded-2xl border border-border bg-white p-6 shadow-xs sm:p-8 lg:col-span-8">
            <Suspense fallback={<QuotationForm />}>
              <QuotationFormWithPreset searchParams={searchParams} />
            </Suspense>
          </div>

          <aside className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-brand-navy/10 bg-brand-navy p-6 text-white">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-gold">
                What You Receive
              </p>
              <ul className="mt-4 space-y-3.5 text-sm text-slate-200">
                {[
                  {
                    icon: ClipboardCheck,
                    text: 'Scope review grounded in your site conditions and project goals.',
                  },
                  {
                    icon: FileCheck2,
                    text: 'Itemized Bill of Quantities direction with clear material outline.',
                  },
                  {
                    icon: ShieldCheck,
                    text: 'No-obligation consultation before any work begins.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.text} className="flex items-start gap-2.5">
                      <Icon
                        className="mt-0.5 size-4 shrink-0 text-brand-gold"
                        aria-hidden="true"
                      />
                      <span className="leading-relaxed">{item.text}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="rounded-2xl border border-border bg-secondary/45 p-6">
              <h2 className="text-base font-bold text-brand-navy">Helpful Details To Include</h2>
              <ul className="mt-3 space-y-2.5 text-xs text-brand-charcoal sm:text-[13px]">
                {[
                  'Approximate land size, floor count, or area',
                  'Whether architectural or structural drawings exist',
                  'Current site condition (bare land vs. existing structure)',
                  'Preferred timeframe for site inspection or kickoff',
                ].map((tip) => (
                  <li key={tip} className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 size-3.5 shrink-0 text-brand-gold"
                      aria-hidden="true"
                    />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 border-t border-border pt-4 text-xs text-slate-600">
                Have a general question instead?{' '}
                <Link
                  href="/contact"
                  className="font-semibold text-brand-navy underline decoration-brand-gold underline-offset-4 hover:text-brand-gold"
                >
                  Send a message &rarr;
                </Link>
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}