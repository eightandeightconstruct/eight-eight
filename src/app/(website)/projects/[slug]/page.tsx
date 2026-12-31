import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ArrowLeft, Building2, Calendar, MapPin } from 'lucide-react';
import { LoadingState } from '@/components/shared/loading-state';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  MediaGalleryClient,
  type PublicMediaCardItem,
} from '@/components/website/media-gallery-client';
import { getPublishedPublicProjectBySlug } from '@/lib/public-projects';
import { getPublishedWebsiteMedia } from '@/lib/website-media';
import { PLACEMENT_META } from '@/types/website-media';

export const metadata: Metadata = {
  title: 'Project Details',
};

async function ProjectDetailGallery({
  slug,
  title,
  coverImageUrl,
}: {
  slug: string;
  title: string;
  coverImageUrl: string | null;
}) {
  const items = await getPublishedWebsiteMedia({
    projectSlug: slug,
    limit: 24,
  });

  if (items.length === 0) {
    if (coverImageUrl) {
      return (
        <div className="overflow-hidden rounded-2xl border border-border bg-secondary/40">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverImageUrl}
            alt={title}
            className="aspect-[16/9] w-full object-cover"
          />
        </div>
      );
    }

    return (
      <div className="flex aspect-[16/9] items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/40 p-6 text-center">
        <div className="space-y-2">
          <Building2 className="mx-auto size-10 text-brand-navy/50" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            No site photos linked to this project yet. Upload photos in Website Media
            or Public Portfolio and link them to &ldquo;{title}&rdquo; to display them here.
          </p>
        </div>
      </div>
    );
  }

  const cards: PublicMediaCardItem[] = items.map((item) => ({
    id: item.id,
    title: item.title,
    caption: item.caption,
    alt_text: item.alt_text,
    placement: item.placement,
    placementLabel: PLACEMENT_META[item.placement].label,
    media_type: item.media_type,
    public_url: item.public_url,
    project_slug: item.project_slug,
    projectTitle: title,
  }));

  return (
    <section className="space-y-4">
      <div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
          Site Photos &amp; Progress
        </p>
        <h2 className="mt-1 text-2xl font-medium tracking-[-0.025em] text-[#0E1318]">
          Project gallery ({cards.length})
        </h2>
      </div>
      <MediaGalleryClient items={cards} showFilters={false} hideProjectLink />
    </section>
  );
}

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await getPublishedPublicProjectBySlug(slug);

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
          {project.start_date ? (
            <span className="flex items-center gap-1.5">
              <Calendar className="size-4 text-brand-navy" aria-hidden="true" />
              {project.start_date}
              {project.completion_date ? ` — ${project.completion_date}` : ''}
            </span>
          ) : null}
          {project.client_label ? <span>Client: {project.client_label}</span> : null}
        </div>
      </div>

      <div className="max-w-3xl space-y-3">
        <h2 className="text-xl font-bold">Project Scope</h2>
        <p className="leading-relaxed text-muted-foreground">{project.description}</p>
      </div>

      <Suspense
        fallback={<div className="ee-glass h-56 animate-pulse rounded-2xl" />}
      >
        <ProjectDetailGallery
          slug={project.slug}
          title={project.title}
          coverImageUrl={project.cover_image_url}
        />
      </Suspense>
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