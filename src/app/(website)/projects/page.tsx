import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Building2, Compass, HardHat } from 'lucide-react';
import { ProjectsBrowser } from '@/components/website/projects-browser';
import { ProjectMediaShowcase } from '@/components/website/website-media-slots';
import { PUBLIC_PROJECTS } from '@/config/company';

export const metadata: Metadata = {
  title: 'Projects',
  description:
    'Browse Eight&Eight construction, civil engineering, renovation, and infrastructure projects and site photography.',
};

export default function ProjectsPage() {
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
            Project Portfolio
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
            Work built to specification and documented on site.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200/90 sm:text-base">
            Explore our published residential, commercial, civil engineering, and
            renovation portfolio—alongside approved field photography from active sites.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {PUBLIC_PROJECTS.length > 0 ? (
          <ProjectsBrowser projects={PUBLIC_PROJECTS} />
        ) : (
          <section className="rounded-2xl border border-border bg-secondary/35 p-6 sm:p-10">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="space-y-4 lg:col-span-7">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-brand-gold">
                  Capability Review &amp; Site Walkthroughs
                </p>
                <h2 className="text-2xl font-bold text-brand-navy sm:text-3xl">
                  Request a tailored project walkthrough for your build type.
                </h2>
                <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                  Share your intended project—residential build, commercial renovation,
                  roadwork, or drainage—and our team will walk you through relevant scope
                  planning, material standards, and delivery timelines.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Link
                    href="/request-quotation"
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light"
                  >
                    Request a Quotation
                    <ArrowRight className="size-4 text-brand-gold" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/services"
                    className="inline-flex h-11 items-center rounded-lg border border-border bg-white px-5 text-sm font-semibold text-brand-navy hover:bg-secondary"
                  >
                    Explore Services
                  </Link>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
                {[
                  {
                    icon: Building2,
                    title: 'Residential & Commercial',
                    text: 'New builds, apartments, offices & structural upgrades.',
                  },
                  {
                    icon: Compass,
                    title: 'Civil & Roadworks',
                    text: 'Grading, paved access roads, culverts & site drainage.',
                  },
                  {
                    icon: HardHat,
                    title: 'Turnkey Supervision',
                    text: 'Daily field oversight, quality gates & clean handover.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3 rounded-xl border border-border bg-white p-4"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-navy/5 text-brand-gold">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-brand-navy">{item.title}</p>
                        <p className="text-xs text-slate-600">{item.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        <Suspense fallback={null}>
          <ProjectMediaShowcase />
        </Suspense>
      </div>
    </div>
  );
}