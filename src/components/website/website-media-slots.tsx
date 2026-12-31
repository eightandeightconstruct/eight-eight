import Image from 'next/image';
import Link from 'next/link';
import { getPublishedPublicProjects } from '@/lib/public-projects';
import { getPublishedWebsiteMedia } from '@/lib/website-media';
import {
  PLACEMENT_META,
  type WebsiteMediaItem,
  type WebsiteMediaPlacement,
} from '@/types/website-media';
import {
  MediaGalleryClient,
  type PublicMediaCardItem,
} from '@/components/website/media-gallery-client';

function toCardItems(
  items: WebsiteMediaItem[],
  projectMap: Map<string, string>
): PublicMediaCardItem[] {
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    caption: item.caption,
    alt_text: item.alt_text,
    placement: item.placement,
    placementLabel: PLACEMENT_META[item.placement].label,
    media_type: item.media_type,
    public_url: item.public_url,
    project_slug: item.project_slug,
    projectTitle: item.project_slug ? projectMap.get(item.project_slug) ?? null : null,
  }));
}

async function getProjectTitleMap() {
  const projects = await getPublishedPublicProjects();
  const map = new Map<string, string>();
  for (const p of projects) {
    map.set(p.slug, p.title);
  }
  return map;
}

export async function HeroMediaBackdrop() {
  const items = await getPublishedWebsiteMedia({ placements: ['hero'], limit: 1 });
  const hero = items[0];
  if (!hero) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {hero.media_type === 'video' ? (
        <video
          src={hero.public_url}
          autoPlay
          muted
          loop
          playsInline
          className="size-full object-cover"
        />
      ) : (
        <Image
          src={hero.public_url}
          alt={hero.alt_text ?? hero.title}
          fill
          unoptimized
          loading="eager"
          fetchPriority="high"
          sizes="100vw"
          className="ee-kenburns object-cover object-center"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#091525]/45 via-transparent to-[#091525]/15" />
    </div>
  );
}

export async function SiteGallerySection() {
  const [items, projectMap] = await Promise.all([
    getPublishedWebsiteMedia({
      placements: ['gallery', 'equipment'],
      limit: 6,
    }),
    getProjectTitleMap(),
  ]);
  if (items.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
            Field Showcase
          </p>
          <h2 className="mt-1 text-2xl font-medium tracking-[-0.025em] text-[#0E1318] sm:text-3xl">
            Recent site progress &amp; fleet
          </h2>
        </div>
        <Link
          href="/projects"
          className="text-xs font-bold text-[#0E1318] hover:text-[#9A7210]"
        >
          View all projects &rarr;
        </Link>
      </div>
      <MediaGalleryClient items={toCardItems(items, projectMap)} showFilters />
    </section>
  );
}

export interface ProjectMediaShowcaseProps {
  projectSlug?: string;
  placements?: WebsiteMediaPlacement[];
  eyebrow?: string;
  heading?: string;
  limit?: number;
  showFilters?: boolean;
}

export async function ProjectMediaShowcase({
  projectSlug,
  placements = ['project', 'gallery', 'equipment'],
  eyebrow,
  heading,
  limit = 24,
  showFilters = true,
}: ProjectMediaShowcaseProps = {}) {
  const [items, projectMap] = await Promise.all([
    getPublishedWebsiteMedia({
      placements: projectSlug ? undefined : placements,
      projectSlug,
      limit,
    }),
    projectSlug ? Promise.resolve(new Map<string, string>()) : getProjectTitleMap(),
  ]);
  if (items.length === 0) return null;

  const cards = toCardItems(items, projectMap);

  return (
    <div className="space-y-4">
      {eyebrow || heading ? (
        <div className="px-1">
          {eyebrow ? (
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
              {eyebrow}
            </p>
          ) : null}
          {heading ? (
            <h2 className="mt-1 text-2xl font-medium tracking-[-0.025em] text-[#0E1318] sm:text-3xl">
              {heading}
            </h2>
          ) : null}
        </div>
      ) : null}
      <MediaGalleryClient
        items={cards}
        showFilters={showFilters && !projectSlug}
        hideProjectLink={Boolean(projectSlug)}
      />
    </div>
  );
}

export async function ServicesMediaShowcase() {
  const [items, projectMap] = await Promise.all([
    getPublishedWebsiteMedia({
      placements: ['service'],
      limit: 12,
    }),
    getProjectTitleMap(),
  ]);
  if (items.length === 0) return null;

  return (
    <section className="space-y-4 pt-4">
      <div className="px-1">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
          Capabilities In Practice
        </p>
        <h2 className="mt-1 text-2xl font-medium tracking-[-0.025em] text-[#0E1318] sm:text-3xl">
          Work across our disciplines
        </h2>
      </div>
      <MediaGalleryClient items={toCardItems(items, projectMap)} showFilters={false} />
    </section>
  );
}

export async function TeamMediaShowcase() {
  const [items, projectMap] = await Promise.all([
    getPublishedWebsiteMedia({
      placements: ['team'],
      limit: 12,
    }),
    getProjectTitleMap(),
  ]);
  if (items.length === 0) return null;

  return (
    <section className="space-y-4 pt-4">
      <div className="px-1">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
          People &amp; Site Culture
        </p>
        <h2 className="mt-1 text-2xl font-medium tracking-[-0.025em] text-[#0E1318] sm:text-3xl">
          On the ground with our team
        </h2>
      </div>
      <MediaGalleryClient items={toCardItems(items, projectMap)} showFilters={false} />
    </section>
  );
}