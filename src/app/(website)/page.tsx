import { Suspense } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Images,
  MessageSquare,
  Sparkles,
  Video,
} from 'lucide-react';
import { HeroBannerImage } from '@/components/website/hero-banner-image';
import {
  HomeProjectsFallback,
  HomeProjectsSnapshot,
} from '@/components/website/home-projects-snapshot';
import { ServicePillars } from '@/components/website/service-pillars';
import { TestimonialsSection } from '@/components/website/testimonials-section';
import {
  HeroMediaBackdrop,
  ProjectMediaShowcase,
} from '@/components/website/website-media-slots';
import { siteConfig } from '@/config/site';

export default function HomePage() {
  return (
    <div className="w-full">
      {/* Full-Width Edge-to-Edge Main Hero */}
      <section className="relative flex min-h-[490px] w-full items-center justify-center overflow-hidden bg-[#091525] px-5 py-16 text-center text-white shadow-xl shadow-slate-900/15 sm:min-h-[550px] sm:px-10 sm:py-24 lg:min-h-[610px]">
        <div className="absolute inset-0 z-0">
          <HeroBannerImage />
          <Suspense fallback={null}>
            <HeroMediaBackdrop />
          </Suspense>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#07111f]/62 via-[#07111f]/48 to-[#07111f]/76"
        />

        <div className="relative z-20 mx-auto flex max-w-3xl flex-col items-center">
          <div className="ee-reveal inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/14 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md">
            <Sparkles className="size-3.5 text-brand-gold" aria-hidden="true" />
            <span>{siteConfig.tagline}</span>
          </div>

          <h1 className="ee-reveal ee-reveal-d1 mt-5 text-[2.35rem] leading-[1.06] font-medium tracking-[-0.035em] text-white sm:text-5xl lg:text-[4rem]">
            Modern builds,
            <span className="mt-1 block text-brand-gold">verified on site.</span>
          </h1>

          <p className="ee-reveal ee-reveal-d2 mt-4 max-w-lg text-[15px] leading-relaxed text-slate-100/95 sm:text-base">
            Homes, commercial spaces, and turnkey finishing &mdash; clean design with live
            supervision.
          </p>

          <div className="ee-reveal ee-reveal-d3 mt-8 flex w-full max-w-sm flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
            <Link
              href={siteConfig.routes.requestQuotation}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand-gold px-8 text-sm font-bold text-[#0E1318] shadow-lg shadow-black/25 transition-transform hover:-translate-y-0.5 hover:bg-amber-400"
            >
              Request Quote
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href={siteConfig.routes.bookCall}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/30 bg-white/16 px-8 text-sm font-semibold text-white backdrop-blur-md transition-transform hover:-translate-y-0.5 hover:bg-white/24"
            >
              <Video className="size-4 text-brand-gold" aria-hidden="true" />
              Book Video Call
            </Link>
          </div>

          <div className="ee-reveal ee-reveal-d3 mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-100">
            {['4 Core Pillars', 'Live Site Photos', 'Video Call Ready'].map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-400" aria-hidden="true" />
                <span>{item}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Main Content Container Below Hero */}
      <div className="mx-auto max-w-5xl space-y-12 px-3 pt-12 pb-10 sm:space-y-16 sm:px-6 sm:pt-16">
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4 px-1">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
                What We Do
              </p>
              <h2 className="mt-1 text-2xl font-medium tracking-[-0.025em] text-[#0E1318] sm:text-3xl">
                Key pillars
              </h2>
            </div>
            <Link
              href={siteConfig.routes.services}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200/90 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[#0E1318] hover:border-brand-gold/50"
            >
              All 14
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="ee-pillars-styled">
            <ServicePillars />
          </div>
        </section>

        <Suspense fallback={<HomeProjectsFallback />}>
          <HomeProjectsSnapshot />
        </Suspense>

        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4 px-1">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
                <Images className="size-3.5" aria-hidden="true" />
                Project Photos
              </p>
              <h2 className="mt-1 text-2xl font-medium tracking-[-0.025em] text-[#0E1318] sm:text-3xl">
                From site
              </h2>
            </div>
            <Link
              href={siteConfig.routes.projects}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200/90 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[#0E1318] hover:border-brand-gold/50"
            >
              Gallery
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <Suspense
            fallback={<div className="ee-glass h-48 animate-pulse rounded-[1.75rem]" />}
          >
            <ProjectMediaShowcase />
          </Suspense>
        </section>

        <Suspense fallback={null}>
          <TestimonialsSection />
        </Suspense>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="ee-glass-strong flex flex-col justify-between rounded-[1.75rem] p-6 sm:p-7">
            <div className="space-y-2">
              <span className="flex size-10 items-center justify-center rounded-full bg-slate-900/6 text-[#0E1318]">
                <MessageSquare className="size-4" aria-hidden="true" />
              </span>
              <h2 className="pt-2 text-2xl font-medium text-[#0E1318]">Enquiries</h2>
              <p className="text-xs text-slate-500">
                Send drawings, plot location, or questions.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link
                href={siteConfig.routes.requestQuotation}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0E1318] px-6 text-xs font-bold text-brand-gold hover:bg-[#1a222b]"
              >
                Request Quote
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
              <Link
                href={siteConfig.routes.contact}
                className="inline-flex h-11 items-center rounded-full border border-slate-200 bg-white px-6 text-xs font-semibold text-[#0E1318] hover:bg-slate-50"
              >
                Contact
              </Link>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[1.75rem] bg-[#0E1318] p-6 text-white shadow-xl shadow-slate-900/15 sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-14 -right-14 size-44 rounded-full bg-brand-gold/25 blur-3xl"
            />
            <div className="relative flex h-full flex-col justify-between">
              <div className="space-y-2">
                <span className="flex size-10 items-center justify-center rounded-full bg-brand-gold text-[#0E1318]">
                  <Video className="size-4" aria-hidden="true" />
                </span>
                <h2 className="pt-2 text-2xl font-medium text-white">
                  Video Call Appointment
                </h2>
                <p className="text-xs text-slate-300">
                  WhatsApp Video, Google Meet, or Zoom.
                </p>
              </div>
              <div className="mt-6">
                <Link
                  href={siteConfig.routes.bookCall}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-gold px-6 text-xs font-bold text-[#0E1318] hover:bg-amber-400"
                >
                  Pick a Time Slot
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}