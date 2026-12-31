import { Suspense } from 'react';
import { TeamMediaShowcase } from '@/components/website/website-media-slots';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  ClipboardCheck,
  FileCheck2,
  HardHat,
  ShieldCheck,
} from 'lucide-react';
import { COMPANY_SERVICES, WHY_CHOOSE_ITEMS } from '@/config/company';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Learn how Eight&Eight delivers disciplined construction, engineering supervision, transparent costing, and structured project accountability.',
};

const DELIVERY_TIERS = [
  {
    index: '01',
    title: 'Executive Oversight',
    description:
      'Strategic direction, major approvals, quality accountability, and direct alignment with client objectives across active builds.',
  },
  {
    index: '02',
    title: 'Project Controls & Administration',
    description:
      'Scheduling, Bills of Quantities, procurement tracking, documented site report reviews, and formal commercial communication.',
  },
  {
    index: '03',
    title: 'Dedicated Site Supervision',
    description:
      'Daily field execution, crew coordination, incoming material checks, safety briefings, and photographic progress logging.',
  },
] as const;

const QUALITY_PILLARS = [
  {
    title: 'Clear Scope & Documentation',
    description:
      'Specifications, drawings, and work packages stay aligned from initial proposal through final inspection.',
    icon: ClipboardCheck,
  },
  {
    title: 'On-Site Safety Discipline',
    description:
      'Hazard awareness, clean site organization, and PPE expectations protect workers, neighbors, and project assets.',
    icon: ShieldCheck,
  },
  {
    title: 'Verified Workmanship',
    description:
      'Key phases—foundations, structural frames, MEP rough-ins, and finishes—are reviewed sequentially before moving forward.',
    icon: HardHat,
  },
  {
    title: 'Traceable Handover',
    description:
      'Clients receive organized progress updates, snag-resolution tracking, and formal completion documentation.',
    icon: FileCheck2,
  },
] as const;

export default function AboutPage() {
  return (
    <div>
      {/* Editorial Header */}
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
            About Eight&amp;Eight
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
            Construction built on clear systems, not guesswork.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200/90 sm:text-base">
            We bring practical engineering, structured procurement, daily field supervision,
            and transparent client reporting together inside one disciplined delivery model.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-16 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {/* Overview & Governance */}
        <section className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-6">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              Our Approach
            </p>
            <h2 className="text-2xl font-bold sm:text-3xl">
              Connecting engineering craftsmanship with reliable project controls.
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              Construction projects fall behind when communication breaks between design,
              purchasing, site crews, and leadership. Eight&amp;Eight eliminates that gap by
              managing all {COMPANY_SERVICES.length} core disciplines through one coordinated
              operational workflow—so site reports, material requests, inspections, and
              commercial decisions stay connected.
            </p>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              Whether delivering a private residence, a commercial renovation, civil
              drainage, or an estate road network, our focus remains constant: build safely,
              verify every stage, communicate honestly, and hand over work that endures.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/request-quotation"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light"
              >
                Request a Quotation
                <ArrowRight className="size-4 text-brand-gold" aria-hidden="true" />
              </Link>
              <Link
                href="/services"
                className="inline-flex h-11 items-center rounded-lg border border-border px-5 text-sm font-semibold text-brand-navy hover:bg-secondary"
              >
                View All {COMPANY_SERVICES.length} Services
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-brand-navy/10 bg-brand-navy p-6 text-white shadow-lg sm:p-8 lg:col-span-6">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-gold">
              Accountability Structure
            </p>
            <h3 className="mt-1.5 text-xl font-bold text-white">
              Three tiers of project oversight
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Every field report and site decision passes through clear review before sign-off.
            </p>
            <div className="mt-5 space-y-3">
              {DELIVERY_TIERS.map((tier) => (
                <div
                  key={tier.index}
                  className="rounded-xl border border-white/10 bg-white/[0.05] p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-brand-gold">
                      {tier.index}
                    </span>
                    <h4 className="text-sm font-semibold text-white">{tier.title}</h4>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    {tier.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Operating Principles */}
        <section className="space-y-6">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              Operating Principles
            </p>
            <h2 className="mt-1 text-2xl font-bold sm:text-3xl">
              What clients can expect on every engagement
            </h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            {WHY_CHOOSE_ITEMS.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-border bg-white p-6"
              >
                <h3 className="text-lg font-bold text-brand-navy">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Quality & Safety Pillars */}
        <section className="rounded-2xl border border-border bg-secondary/45 p-6 sm:p-10">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              Site Standards
            </p>
            <h2 className="mt-1 text-2xl font-bold text-brand-navy sm:text-3xl">
              Quality, safety &amp; commercial discipline
            </h2>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {QUALITY_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-xl border border-border bg-white p-5"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-brand-navy text-brand-gold">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-sm font-bold text-brand-navy">{pillar.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <Suspense fallback={null}>
          <TeamMediaShowcase />
        </Suspense>
      </div>
    </div>
  );
}