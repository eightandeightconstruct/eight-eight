import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ArrowLeft, Building2, Calendar, MapPin } from 'lucide-react';
import { LoadingState } from '@/components/shared/loading-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { PUBLIC_PROJECTS } from '@/config/company';

export const metadata: Metadata = {
  title: 'Project Details',
};

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = PUBLIC_PROJECTS.find((item) => item.slug === slug);

  if (!project) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-12 sm:px-6 lg:px-8">
      <Link
        href="/projects"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-navy hover:text-brand-gold"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Projects
      </Link>

      <div className="space-y-4 border-b border-border pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={project.status} />
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-gold">
            {project.category}
          </span>
        </div>
        <h1 className="text-3xl font-bold sm:text-4xl">{project.title}</h1>
        <div className="flex flex-wrap gap-5 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <MapPin className="size-4 text-brand-navy" aria-hidden="true" />
            {project.location}
          </span>
          {project.startDate ? (
            <span className="flex items-center gap-1.5">
              <Calendar className="size-4 text-brand-navy" aria-hidden="true" />
              {project.startDate}
              {project.completionDate ? ` — ${project.completionDate}` : ''}
            </span>
          ) : null}
          {project.clientLabel ? <span>Client: {project.clientLabel}</span> : null}
        </div>
      </div>

      <div className="flex aspect-[16/9] items-center justify-center rounded-xl border border-dashed border-border bg-secondary/40 text-center">
        <div className="space-y-2">
          <Building2 className="mx-auto size-10 text-brand-navy/50" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            Approved project gallery loads from Supabase Storage.
          </p>
        </div>
      </div>

      <div className="max-w-3xl space-y-3">
        <h2 className="text-xl font-bold">Project Scope</h2>
        <p className="leading-relaxed text-muted-foreground">{project.description}</p>
      </div>
    </div>
  );
}

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={3} />
        </div>
      }
    >
      <ProjectDetailContent params={params} />
    </Suspense>
  );
}