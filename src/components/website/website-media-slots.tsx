import Image from 'next/image';
import Link from 'next/link';
import { getPublishedWebsiteMedia } from '@/lib/website-media';
import { PLACEMENT_META } from '@/types/website-media';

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
          className="size-full object-cover opacity-55"
        />
      ) : (
        <Image
          src={hero.public_url}
          alt={hero.alt_text ?? hero.title}
          fill
          loading="eager"
          sizes="100vw"
          className="object-cover opacity-55"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0f2342]/92 via-[#0f2342]/78 to-[#0f2342]/60" />
    </div>
  );
}

export async function SiteGallerySection() {
  const items = await getPublishedWebsiteMedia({
    placements: ['gallery', 'project', 'equipment'],
    limit: 6,
  });
  if (items.length === 0) return null;

  return (
    <section className="border-b border-border bg-white">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
              Field Showcase
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Recent Site Progress &amp; Equipment
            </h2>
          </div>
          <Link
            href="/projects"
            className="text-sm font-semibold text-brand-navy hover:text-brand-gold"
          >
            View all projects &rarr;
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <figure
              key={item.id}
              className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
            >
              <div className="relative aspect-[16/10] bg-brand-navy">
                {item.media_type === 'video' ? (
                  <video
                    src={item.public_url}
                    controls
                    preload="metadata"
                    className="size-full object-cover"
                  />
                ) : (
                  <Image
                    src={item.public_url}
                    alt={item.alt_text ?? item.title}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover"
                  />
                )}
              </div>
              <figcaption className="space-y-1 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-gold">
                  {PLACEMENT_META[item.placement].label}
                </p>
                <p className="text-sm font-bold text-foreground">{item.title}</p>
                {item.caption ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.caption}
                  </p>
                ) : null}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

export async function ProjectMediaShowcase() {
  const items = await getPublishedWebsiteMedia({
    placements: ['project', 'gallery', 'equipment'],
    limit: 12,
  });
  if (items.length === 0) return null;

  return (
    <section className="space-y-5 border-t border-border pt-10">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
          Live Site Media
        </p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight">
          Project Gallery &amp; Equipment Highlights
        </h2>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <figure
            key={item.id}
            className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
          >
            <div className="relative aspect-[16/10] bg-brand-navy">
              {item.media_type === 'video' ? (
                <video
                  src={item.public_url}
                  controls
                  preload="metadata"
                  className="size-full object-cover"
                />
              ) : (
                <Image
                  src={item.public_url}
                  alt={item.alt_text ?? item.title}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover"
                />
              )}
            </div>
            <figcaption className="space-y-1 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-gold">
                {PLACEMENT_META[item.placement].label}
              </p>
              <p className="text-sm font-bold">{item.title}</p>
              {item.caption ? (
                <p className="text-xs text-muted-foreground">{item.caption}</p>
              ) : null}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}