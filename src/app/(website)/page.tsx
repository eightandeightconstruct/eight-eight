import { Suspense } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FileCheck2,
  Hammer,
  HardHat,
  Home,
  Layers,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Quote,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { HeroBannerImage } from '@/components/website/hero-banner-image';
import { ProjectCard } from '@/components/website/project-card';
import { ServiceIcon } from '@/components/website/service-icon';
import {
  HeroMediaBackdrop,
  SiteGallerySection,
} from '@/components/website/website-media-slots';
import {
  CLIENT_TESTIMONIALS,
  COMPANY_CONTACT,
  COMPANY_SERVICES,
  COMPANY_STATS,
  PUBLIC_PROJECTS,
  WHY_CHOOSE_ITEMS,
} from '@/config/company';
import { siteConfig } from '@/config/site';

const SECTORS = [
  {
    code: 'SEC-01',
    title: 'Residential & Housing',
    description:
      'Private residences, multi-unit apartments, duplexes, and residential estates built for structural longevity and clean architectural finish.',
    highlights: ['Ground-up construction', 'Structural frames & roofing', 'MEP & interior finishing'],
    icon: Home,
  },
  {
    code: 'SEC-02',
    title: 'Commercial & Office',
    description:
      'Purpose-built corporate offices, retail complexes, showrooms, and mixed-use properties engineered for daily durability and efficient space planning.',
    highlights: ['Commercial shells & cores', 'Corporate fit-outs', 'Facility upgrades'],
    icon: Building2,
  },
  {
    code: 'SEC-03',
    title: 'Civil & Infrastructure',
    description:
      'Access roads, drainage systems, concrete works, retaining structures, and external site engineering delivered to strict specification.',
    highlights: ['Paved roads & grading', 'Stormwater drainage', 'Perimeter & site works'],
    icon: Layers,
  },
  {
    code: 'SEC-04',
    title: 'Renovations & Remodeling',
    description:
      'Structural rehabilitation, space reconfiguration, waterproofing, and exterior modernization that extend the life and value of existing assets.',
    highlights: ['Structural retrofits', 'Interiors & tiling', 'Maintenance contracts'],
    icon: Hammer,
  },
] as const;

const DELIVERY_PROCESS = [
  {
    step: '01',
    title: 'Brief & Consultation',
    description:
      'Share your project goal, site location, drawings (if ready), and preferred timeline through our quotation form or direct contact channel.',
    icon: MessageSquare,
  },
  {
    step: '02',
    title: 'Site Assessment',
    description:
      'Our engineering team evaluates access, soil and site conditions, utilities, and existing structures to prevent costly surprises during execution.',
    icon: Compass,
  },
  {
    step: '03',
    title: 'BOQ & Formal Proposal',
    description:
      'You receive a clear Bill of Quantities, material specification summary, phased work schedule, and milestone payment structure before work begins.',
    icon: ClipboardCheck,
  },
  {
    step: '04',
    title: 'Supervised Construction',
    description:
      'Dedicated site supervision manages daily workforce output, material verification, quality checks, and documented progress reporting.',
    icon: HardHat,
  },
  {
    step: '05',
    title: 'Inspection & Handover',
    description:
      'Every deliverable goes through snag resolution, structural and finishing walkthroughs, and formal handover documentation.',
    icon: FileCheck2,
  },
] as const;

const OPERATIONAL_STANDARDS = [
  {
    label: 'Transparent Costing',
    detail: 'Itemized Bills of Quantities & milestone approvals before every stage.',
    icon: ClipboardCheck,
  },
  {
    label: 'Supervised Execution',
    detail: 'Dedicated on-site oversight keeping drawings, quality, and pace aligned.',
    icon: HardHat,
  },
  {
    label: 'Safety & Quality First',
    detail: 'Documented inspections, material checks, and HSE discipline across sites.',
    icon: ShieldCheck,
  },
  {
    label: 'Clear Reporting',
    detail: 'Structured site updates, photographic logs, and traceable procurement records.',
    icon: FileCheck2,
  },
] as const;

const CLIENT_ASSURANCES = [
  {
    index: '01',
    title: 'Clear Scope Definition',
    description: 'Every material spec, work package, and exclusion documented upfront.',
  },
  {
    index: '02',
    title: 'Verified Material Control',
    description: 'Incoming deliveries tracked against project requirements to limit waste.',
  },
  {
    index: '03',
    title: 'Phased Quality Gateways',
    description: 'Foundation, frame, MEP, and finishing checks signed off sequentially.',
  },
  {
    index: '04',
    title: 'Single Point of Accountability',
    description: 'Direct coordination from initial estimate through final handover.',
  },
] as const;

export default function HomePage() {
  const featuredProjects = PUBLIC_PROJECTS.filter((p) => p.featured);
  const completedProjects = PUBLIC_PROJECTS.filter((p) => p.status === 'Completed');
  const ongoingProjects = PUBLIC_PROJECTS.filter((p) => p.status === 'Ongoing');
  const hasPortfolio =
    featuredProjects.length > 0 ||
    completedProjects.length > 0 ||
    ongoingProjects.length > 0;

  const verifiedStats = COMPANY_STATS.filter((stat) => Boolean(stat.value));
  const flagshipServices = COMPANY_SERVICES.slice(0, 6);
  const remainingServices = COMPANY_SERVICES.slice(6);

  const address = COMPANY_CONTACT.address?.trim() ?? '';
  const phone = COMPANY_CONTACT.phone?.trim() ?? '';
  const email = COMPANY_CONTACT.email?.trim() ?? '';
  const hasContactDetails = Boolean(address || phone || email);

  return (
    <div>
      {/* 1. Architectural Hero & Twilight Construction Banner */}
      <section className="relative overflow-hidden bg-brand-navy text-white">
        {/* Background Layer 1: High-res Twilight Construction Hero Photo */}
        <HeroBannerImage />

        {/* Background Layer 2: Portal-uploaded photo automatically overrides when present */}
        <Suspense fallback={null}>
          <HeroMediaBackdrop />
        </Suspense>

        {/* Luxury Editorial Vignette (strong contrast on left copy, glowing tower on right) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#071529]/95 via-[#0b1f3a]/78 to-[#0b1f3a]/32"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#071529]/90 via-transparent to-[#071529]/45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '72px 72px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-gold/55 to-transparent"
        />

        <div className="relative mx-auto flex max-w-7xl flex-col justify-between px-4 pt-14 pb-10 sm:px-6 sm:pt-20 sm:pb-12 lg:min-h-[640px] lg:px-8 lg:pt-24">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-7">
              <p className="inline-flex items-center gap-2.5 rounded-full border border-brand-gold/45 bg-brand-navy/55 px-4 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold backdrop-blur-sm">
                <span
                  className="inline-block size-1.5 rotate-45 bg-brand-gold"
                  aria-hidden="true"
                />
                {siteConfig.shortTagline}
              </p>

              <h1 className="text-[2.15rem] leading-[1.06] font-bold tracking-[-0.032em] text-white drop-shadow-sm sm:text-5xl lg:text-[3.75rem]">
                Precision construction built on transparency and{' '}
                <span className="text-brand-gold">accountable delivery.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-100/90 sm:text-[1.08rem]">
                From structural builds and civil engineering to renovations and turnkey
                finishing, Eight&amp;Eight pairs disciplined site supervision with clear
                cost reporting—delivering lasting work without guesswork.
              </p>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
                <Link
                  href={siteConfig.routes.requestQuotation}
                  className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand-gold px-6 text-sm font-bold text-brand-navy shadow-xl shadow-black/25 transition-colors hover:bg-amber-400 sm:w-auto"
                >
                  Request a Free Quotation
                  <ArrowRight
                    className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  href={siteConfig.routes.services}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-white/30 bg-brand-navy/45 px-6 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:border-white/55 hover:bg-white/15 sm:w-auto"
                >
                  Explore Services
                </Link>
              </div>
            </div>

            {/* Glassmorphic Executive Project Brief Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/18 bg-[#08172b]/72 p-6 shadow-2xl shadow-black/35 backdrop-blur-xl sm:p-7">
                <div className="flex items-center justify-between gap-3 border-b border-white/12 pb-4">
                  <div>
                    <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-brand-gold">
                      Start Your Build
                    </p>
                    <h2 className="mt-1 text-xl font-semibold text-white">
                      Get a structured project estimate
                    </h2>
                  </div>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand-gold/30 bg-brand-gold/15 text-brand-gold">
                    <HardHat className="size-5" aria-hidden="true" />
                  </span>
                </div>

                <ul className="mt-5 space-y-3 text-sm text-slate-100/90">
                  {[
                    'Scope & drawing review tailored to your site',
                    'Site inspection & technical feasibility walkthrough',
                    'Itemized BOQ, material outline & realistic schedule',
                    'Milestone-driven delivery with documented updates',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 size-4 shrink-0 text-brand-gold"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 flex flex-col gap-2.5">
                  <Link
                    href={siteConfig.routes.requestQuotation}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-bold text-brand-navy transition-colors hover:bg-brand-gold-soft"
                  >
                    Tell Us About Your Project
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/contact"
                    className="inline-flex h-10 w-full items-center justify-center rounded-lg text-xs font-semibold text-slate-200/90 transition-colors hover:text-white"
                  >
                    Have questions first? Talk to our team &rarr;
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Integrated Architectural Bottom Trust Rail */}
          <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/15 pt-6 sm:grid-cols-4">
            {[
              { k: '14', v: 'Core Disciplines' },
              { k: '3-Tier', v: 'Site Oversight' },
              { k: 'BOQ-Led', v: 'Transparent Costing' },
              { k: 'Turnkey', v: 'Design To Handover' },
            ].map((item) => (
              <div key={item.v} className="min-w-0">
                <p className="font-heading text-lg font-bold tracking-tight text-white sm:text-xl">
                  {item.k}
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-brand-gold/90">
                  {item.v}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Operational Guarantee Strip (Zero fabricated numbers) */}
      <section className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {OPERATIONAL_STANDARDS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex items-start gap-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-navy/5 text-brand-navy">
                    <Icon className="size-5 text-brand-gold" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-heading text-sm font-semibold text-brand-navy">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Live approved photography gallery (auto-renders when uploaded via portal) */}
      <Suspense fallback={null}>
        <SiteGallerySection />
      </Suspense>

      {/* 3. Sectors We Build For */}
      <section className="cv-auto mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              01 &middot; Sectors We Serve
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] sm:text-3xl lg:text-4xl">
              Engineered for the projects clients depend on most.
            </h2>
          </div>
          <Link
            href={siteConfig.routes.requestQuotation}
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-navy transition-colors hover:text-brand-gold"
          >
            Discuss your project
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SECTORS.map((sector) => {
            const Icon = sector.icon;
            return (
              <article
                key={sector.code}
                className="group flex flex-col rounded-2xl border border-border bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-gold/60 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-brand-navy text-brand-gold transition-colors group-hover:bg-brand-gold group-hover:text-brand-navy">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-slate-400">
                    {sector.code}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-bold text-brand-navy">{sector.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
                  {sector.description}
                </p>
                <ul className="mt-4 space-y-1.5 border-t border-border/80 pt-4 text-xs text-slate-600">
                  {sector.highlights.map((point) => (
                    <li key={point} className="flex items-center gap-2">
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-brand-gold"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      {/* 4. Detailed Services Showcase + Full Capabilities Index */}
      <section className="cv-auto border-y border-border bg-secondary/45 py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
                02 &middot; What We Do
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] sm:text-3xl lg:text-4xl">
                {COMPANY_SERVICES.length} specialized construction &amp; engineering disciplines
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                Hire us for a single technical scope or complete end-to-end delivery under
                one accountable engineering team.
              </p>
            </div>
            <Link
              href={siteConfig.routes.services}
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-navy transition-colors hover:text-brand-gold"
            >
              Full service breakdown
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {flagshipServices.map((service, index) => (
              <article
                key={service.slug}
                className="group flex flex-col rounded-2xl border border-border bg-white p-6 transition-all duration-200 hover:border-brand-navy/30 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex size-11 items-center justify-center rounded-xl bg-brand-navy text-brand-gold">
                    <ServiceIcon name={service.icon} className="size-5" />
                  </div>
                  <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-bold text-brand-navy">{service.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
                  {service.summary}
                </p>
                <div className="mt-5 flex items-center justify-between border-t border-border/80 pt-4 text-xs font-semibold">
                  <Link
                    href={`${siteConfig.routes.services}#${service.slug}`}
                    className="text-slate-600 transition-colors hover:text-brand-navy"
                  >
                    Service details
                  </Link>
                  <Link
                    href={siteConfig.routes.requestQuotation}
                    className="inline-flex items-center gap-1 text-brand-navy transition-colors group-hover:text-brand-gold"
                  >
                    Request quote
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {remainingServices.length > 0 ? (
            <div className="mt-10 rounded-2xl border border-border bg-white p-6 sm:p-8">
              <div className="flex flex-col gap-2 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-lg font-bold text-brand-navy">
                    Additional Capabilities &amp; Specialist Trades
                  </h3>
                  <p className="text-xs text-slate-600 sm:text-sm">
                    Select any discipline to review scope details or bundle it into your quotation.
                  </p>
                </div>
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-gold">
                  +{remainingServices.length} Disciplines
                </span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {remainingServices.map((service) => (
                  <Link
                    key={service.slug}
                    href={`${siteConfig.routes.services}#${service.slug}`}
                    className="group flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-secondary/30 px-4 py-3 text-sm font-medium text-brand-navy transition-colors hover:border-brand-gold/60 hover:bg-brand-gold-soft/40"
                  >
                    <span className="min-w-0 truncate">{service.title}</span>
                    <ArrowUpRight
                      className="size-4 shrink-0 text-slate-400 transition-colors group-hover:text-brand-gold"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* 5. How We Work (5-Step Client Journey) */}
      <section className="cv-auto mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
            03 &middot; How We Deliver
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] sm:text-3xl lg:text-4xl">
            From first conversation to keys in hand—no blind spots.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
            Every residential, commercial, and civil project moves through five disciplined
            stages so budget, schedule, and workmanship stay aligned.
          </p>
        </div>

        <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {DELIVERY_PROCESS.map((item) => {
            const Icon = item.icon;
            return (
              <li
                key={item.step}
                className="relative flex flex-col rounded-2xl border border-border bg-white p-5 transition-shadow hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold tracking-[0.14em] text-brand-gold">
                    STEP {item.step}
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-lg bg-brand-navy/5 text-brand-navy">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <h3 className="mt-4 text-base font-bold text-brand-navy">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                  {item.description}
                </p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* 6. About & Quality Standards Blueprint (zero internal/placeholder text) */}
      <section className="border-t border-border bg-secondary/40 py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-5 lg:col-span-6">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
                04 &middot; About Eight&amp;Eight
              </p>
              <h2 className="text-2xl font-bold tracking-[-0.025em] sm:text-3xl lg:text-4xl">
                Practical engineering paired with modern site discipline.
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                {siteConfig.vision} We unite structural engineering, procurement control,
                skilled craftsmanship, and documented quality inspections inside one clear
                operating framework—giving homeowners, developers, and corporate clients
                confidence at every milestone.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  href={siteConfig.routes.about}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-brand-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-navy-light"
                >
                  About Our Approach
                  <ArrowRight className="size-4 text-brand-gold" aria-hidden="true" />
                </Link>
                <Link
                  href={siteConfig.routes.projects}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-navy transition-colors hover:text-brand-gold"
                >
                  Browse Portfolio
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-brand-navy/10 bg-brand-navy p-6 text-white shadow-lg sm:p-8">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-2.5">
                    <Wrench className="size-5 text-brand-gold" aria-hidden="true" />
                    <span className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-gold">
                      Site Control Standard
                    </span>
                  </div>
                  <span className="rounded-full border border-white/15 px-2.5 py-0.5 font-mono text-[10px] text-slate-300">
                    ISO-Minded Workflow
                  </span>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {CLIENT_ASSURANCES.map((item) => (
                    <div
                      key={item.index}
                      className="rounded-xl border border-white/10 bg-white/[0.04] p-4"
                    >
                      <span className="font-mono text-[11px] font-medium text-brand-gold">
                        {item.index}
                      </span>
                      <h3 className="mt-1.5 text-sm font-semibold text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Portfolio Showcase (renders live projects when published, confident dossier CTA otherwise) */}
      <section className="cv-auto mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        {hasPortfolio ? (
          <div className="space-y-12">
            {featuredProjects.length > 0 ? (
              <div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
                      05 &middot; Project Portfolio
                    </p>
                    <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Featured Projects</h2>
                  </div>
                  <Link
                    href={siteConfig.routes.projects}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-navy hover:text-brand-gold"
                  >
                    View all projects
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
                <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {featuredProjects.map((project) => (
                    <ProjectCard key={project.slug} project={project} />
                  ))}
                </div>
              </div>
            ) : null}

            {completedProjects.length > 0 || ongoingProjects.length > 0 ? (
              <div className="grid gap-8 lg:grid-cols-2">
                {completedProjects.length > 0 ? (
                  <div className="space-y-4">
                    <h3 className="text-xl font-bold text-brand-navy">Completed Works</h3>
                    <div className="grid gap-4">
                      {completedProjects.slice(0, 2).map((project) => (
                        <ProjectCard key={project.slug} project={project} />
                      ))}
                    </div>
                  </div>
                ) : null}

                {ongoingProjects.length > 0 ? (
                  <div className="space-y-4">
                    <h3 className="text-xl font-bold text-brand-navy">Active Builds</h3>
                    <div className="grid gap-4">
                      {ongoingProjects.slice(0, 2).map((project) => (
                        <ProjectCard key={project.slug} project={project} />
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-brand-navy/12 bg-gradient-to-r from-brand-navy via-brand-navy to-brand-navy-light p-6 text-white sm:p-10 md:flex-row md:items-center">
            <div className="max-w-2xl space-y-2.5">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
                <Building2 className="size-3.5" aria-hidden="true" />
                Project Credentials &amp; Site Walkthroughs
              </p>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">
                Review our capability profile directly with our engineering team.
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                Planning a residential, commercial, or infrastructure build? Request our
                latest capability statement or book a technical consultation tailored to your
                project scope.
              </p>
            </div>
            <Link
              href={siteConfig.routes.requestQuotation}
              className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-gold px-6 text-sm font-bold text-brand-navy transition-colors hover:bg-amber-400 md:w-auto"
            >
              Request Profile &amp; Quote
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>

      {/* 8. Why Choose Eight&Eight */}
      <section className="cv-auto bg-brand-navy py-14 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              Why Eight&amp;Eight
            </p>
            <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl lg:text-4xl">
              Engineered accountability from site ground to final handover.
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {WHY_CHOOSE_ITEMS.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-white/10 bg-brand-navy-light/60 p-6 transition-colors hover:border-brand-gold/40"
              >
                <div className="flex items-start gap-3.5">
                  <CheckCircle2
                    className="mt-0.5 size-5 shrink-0 text-brand-gold"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-lg font-semibold text-white">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                      {item.description}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Verified Statistics (only renders when real values are populated) */}
      {verifiedStats.length >= 3 ? (
        <section className="border-b border-border bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <p className="text-center font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              By The Numbers
            </p>
            <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
              {verifiedStats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-border bg-secondary/35 p-5 text-center sm:p-6"
                >
                  <p className="font-heading text-3xl font-bold text-brand-navy tabular-nums sm:text-4xl">
                    {stat.value}
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-brand-charcoal">
                    {stat.label}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{stat.note}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* 10. Verified Testimonials (only renders when real client quotes exist) */}
      {CLIENT_TESTIMONIALS.length > 0 ? (
        <section className="cv-auto mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="text-center">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-gold">
              Client Perspectives
            </p>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
              What Our Clients Say
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CLIENT_TESTIMONIALS.map((item) => (
              <article
                key={item.id}
                className="flex flex-col rounded-2xl border border-border bg-white p-6 shadow-xs"
              >
                <Quote className="size-6 text-brand-gold" aria-hidden="true" />
                <p className="mt-4 flex-1 text-sm leading-relaxed text-brand-charcoal">
                  &ldquo;{item.quote}&rdquo;
                </p>
                <div className="mt-5 border-t border-border pt-4 text-xs">
                  <p className="font-semibold text-brand-navy">{item.author}</p>
                  <p className="text-slate-500">
                    {item.role}, {item.organization}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* 11. High-Converting Quotation Callout */}
      <section className="border-y border-brand-gold/30 bg-brand-gold-soft/55 py-14 sm:py-16">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div className="max-w-2xl space-y-2.5">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-brand-navy/75">
              Ready To Build?
            </p>
            <h2 className="text-2xl font-bold tracking-[-0.02em] text-brand-navy sm:text-3xl">
              Planning a construction, renovation, or civil engineering project?
            </h2>
            <p className="text-sm leading-relaxed text-brand-charcoal/85 sm:text-base">
              Share your scope, site location, and target schedule. Our team will review your
              brief and follow up with clear next steps and a formal quotation.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:flex-row md:w-auto">
            <Link
              href={siteConfig.routes.requestQuotation}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-navy px-6 text-sm font-bold text-white transition-colors hover:bg-brand-navy-light"
            >
              Request a Quotation
              <ArrowRight className="size-4 text-brand-gold" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex h-12 shrink-0 items-center justify-center rounded-lg border border-brand-navy/25 bg-white px-5 text-sm font-semibold text-brand-navy transition-colors hover:bg-secondary"
            >
              Contact Team
            </Link>
          </div>
        </div>
      </section>

      {/* 12. Direct Contact & Action Row */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {hasContactDetails ? (
          <div className="grid gap-4 sm:gap-5 md:grid-cols-3">
            {address ? (
              <div className="flex items-start gap-3.5 rounded-2xl border border-border bg-white p-5">
                <MapPin className="mt-0.5 size-5 shrink-0 text-brand-gold" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-heading text-sm font-semibold text-brand-navy">
                    Office Address
                  </p>
                  <p className="mt-1 break-words text-sm text-slate-600">{address}</p>
                </div>
              </div>
            ) : null}
            {phone ? (
              <a
                href={`tel:${phone.replace(/[^+\d]/g, '')}`}
                className="flex items-start gap-3.5 rounded-2xl border border-border bg-white p-5 transition-colors hover:border-brand-gold/60"
              >
                <Phone className="mt-0.5 size-5 shrink-0 text-brand-gold" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-heading text-sm font-semibold text-brand-navy">Phone</p>
                  <p className="mt-1 break-words text-sm text-slate-600">{phone}</p>
                </div>
              </a>
            ) : null}
            {email ? (
              <a
                href={`mailto:${email}`}
                className="flex items-start gap-3.5 rounded-2xl border border-border bg-white p-5 transition-colors hover:border-brand-gold/60"
              >
                <Mail className="mt-0.5 size-5 shrink-0 text-brand-gold" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-heading text-sm font-semibold text-brand-navy">Email</p>
                  <p className="mt-1 break-words text-sm text-slate-600">{email}</p>
                </div>
              </a>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-4 sm:gap-5 md:grid-cols-3">
            <Link
              href={siteConfig.routes.requestQuotation}
              className="group flex items-start justify-between gap-3 rounded-2xl border border-border bg-white p-5 transition-colors hover:border-brand-gold/60 hover:bg-brand-gold-soft/20"
            >
              <div>
                <p className="font-heading text-sm font-bold text-brand-navy">
                  Request a Quotation
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Submit project scope, site location, and timeline for a formal estimate.
                </p>
              </div>
              <ArrowUpRight className="size-4 shrink-0 text-brand-gold" aria-hidden="true" />
            </Link>
            <Link
              href={siteConfig.routes.services}
              className="group flex items-start justify-between gap-3 rounded-2xl border border-border bg-white p-5 transition-colors hover:border-brand-gold/60 hover:bg-brand-gold-soft/20"
            >
              <div>
                <p className="font-heading text-sm font-bold text-brand-navy">
                  Explore Capabilities
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Review all {COMPANY_SERVICES.length} construction and engineering services we deliver.
                </p>
              </div>
              <ArrowUpRight className="size-4 shrink-0 text-brand-gold" aria-hidden="true" />
            </Link>
            <Link
              href="/contact"
              className="group flex items-start justify-between gap-3 rounded-2xl border border-border bg-white p-5 transition-colors hover:border-brand-gold/60 hover:bg-brand-gold-soft/20"
            >
              <div>
                <p className="font-heading text-sm font-bold text-brand-navy">
                  Schedule a Consultation
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Send a direct inquiry or request a site inspection with our team.
                </p>
              </div>
              <ArrowUpRight className="size-4 shrink-0 text-brand-gold" aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}