import { Suspense } from 'react';
import { ServicesMediaShowcase } from '@/components/website/website-media-slots';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { ServiceIcon } from '@/components/website/service-icon';
import {
  COMPANY_SERVICES,
  SERVICE_CATEGORY_ORDER,
} from '@/config/company';

export const metadata: Metadata = {
  title: 'Services',
  description:
    'Explore Eight&Eight construction, civil engineering, architectural, structural, MEP, renovation, and project management services.',
};

function categoryAnchor(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default function ServicesPage() {
  let runningIndex = 0;

  return (
    <div>
      {/* Editorial Navy Header */}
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
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
                Capabilities &middot; {COMPANY_SERVICES.length} Disciplines
              </p>
              <h1 className="text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
                Construction &amp; Engineering Services
              </h1>
              <p className="text-sm leading-relaxed text-slate-200/90 sm:text-base">
                Commission a single specialized scope or bundle full end-to-end delivery
                under one supervised engineering and project-control team.
              </p>
            </div>
            <Link
              href="/request-quotation"
              className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-gold px-6 text-sm font-bold text-brand-navy transition-colors hover:bg-amber-400 sm:w-auto"
            >
              Request a Quotation
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Quick Jump Pills */}
          <nav
            aria-label="Service categories"
            className="mt-8 flex flex-wrap gap-2 border-t border-white/10 pt-6"
          >
            {SERVICE_CATEGORY_ORDER.map((category) => (
              <a
                key={category}
                href={`#${categoryAnchor(category)}`}
                className="inline-flex h-9 items-center rounded-full border border-white/20 bg-white/5 px-4 text-xs font-semibold text-white transition-colors hover:border-brand-gold hover:bg-brand-gold hover:text-brand-navy"
              >
                {category}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {/* Grouped Detailed Services */}
      <div className="mx-auto max-w-7xl space-y-16 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {SERVICE_CATEGORY_ORDER.map((category) => {
          const group = COMPANY_SERVICES.filter((s) => s.category === category);
          if (group.length === 0) return null;

          return (
            <section
              key={category}
              id={categoryAnchor(category)}
              className="scroll-mt-24 space-y-6"
            >
              <div className="flex flex-col gap-2 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-gold">
                    {category}
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-brand-navy sm:text-3xl">
                    {category} Solutions
                  </h2>
                </div>
                <p className="font-mono text-xs text-slate-500">
                  {group.length} {group.length === 1 ? 'discipline' : 'disciplines'}
                </p>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                {group.map((service) => {
                  runningIndex += 1;
                  const num = String(runningIndex).padStart(2, '0');
                  return (
                    <article
                      key={service.slug}
                      id={service.slug}
                      className="group flex scroll-mt-24 flex-col rounded-2xl border border-border bg-white p-6 transition-all duration-200 hover:border-brand-gold/60 hover:shadow-md sm:p-7"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-navy text-brand-gold">
                            <ServiceIcon name={service.icon} className="size-5" />
                          </div>
                          <div className="min-w-0">
                            <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-slate-400">
                              SERVICE {num}
                            </span>
                            <h3 className="text-xl font-bold text-brand-navy">
                              {service.title}
                            </h3>
                          </div>
                        </div>
                      </div>

                      <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                        {service.overview}
                      </p>

                      <div className="mt-5 flex-1 rounded-xl border border-border/80 bg-secondary/35 p-4">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-navy/75">
                          Key Deliverables
                        </p>
                        <ul className="mt-2.5 space-y-2 text-xs text-brand-charcoal sm:text-[13px]">
                          {service.deliverables.map((item) => (
                            <li key={item} className="flex items-start gap-2">
                              <CheckCircle2
                                className="mt-0.5 size-3.5 shrink-0 text-brand-gold"
                                aria-hidden="true"
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-5 flex flex-col gap-3 border-t border-border/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-500">
                          <span className="font-semibold text-brand-navy">Best for:</span>{' '}
                          {service.idealFor}
                        </p>
                        <Link
                          href={`/request-quotation?service=${service.slug}`}
                          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand-navy px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-navy-light sm:h-9"
                        >
                          Request Quote
                          <ArrowUpRight className="size-3.5 text-brand-gold" aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}

        <Suspense fallback={null}>
          <ServicesMediaShowcase />
        </Suspense>

        {/* Bottom Conversion Banner */}
        <section className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-brand-gold/30 bg-brand-gold-soft/55 p-6 sm:p-10 md:flex-row md:items-center">
          <div className="max-w-2xl space-y-2">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-navy/75">
              Multi-Trade Bundles
            </p>
            <h2 className="text-2xl font-bold text-brand-navy">
              Need help combining design, structure, MEP &amp; finishing?
            </h2>
            <p className="text-sm leading-relaxed text-brand-charcoal/85">
              Share your plot location, concept, or drawings and we will help structure a
              phased scope and itemized quotation tailored to your goals.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:flex-row md:w-auto">
            <Link
              href="/request-quotation"
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-navy px-6 text-sm font-bold text-white hover:bg-brand-navy-light"
            >
              Start Quotation
              <ArrowRight className="size-4 text-brand-gold" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg border border-brand-navy/25 bg-white px-5 text-sm font-semibold text-brand-navy hover:bg-secondary"
            >
              Ask a Question
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}