import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Building2, Compass, HardHat } from 'lucide-react';
import { ProjectsBrowser } from '@/components/website/projects-browser';
import { ProjectMediaShowcase } from '@/components/website/website-media-slots';
import { LiveProjectsBrowser } from '@/components/website/live-projects-browser';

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
        <Suspense fallback={<div className="ee-glass h-56 animate-pulse rounded-2xl" />}>
          <LiveProjectsBrowser />
        </Suspense>

        <Suspense fallback={null}>
          <ProjectMediaShowcase eyebrow="Live Site Media" heading="Project Gallery, Site Updates & Fleet" />
        </Suspense>
      </div>
    </div>
  );
}