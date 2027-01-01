import Link from 'next/link';
import { Quote, Star } from 'lucide-react';
import { getPublishedPublicProjects } from '@/lib/public-projects';
import { getPublishedTestimonials } from '@/lib/testimonials';

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export async function TestimonialsSection() {
  const [items, projects] = await Promise.all([
    getPublishedTestimonials({ limit: 6 }),
    getPublishedPublicProjects(),
  ]);
  if (items.length === 0) return null;

  const projectMap = new Map<string, string>();
  for (const p of projects) {
    projectMap.set(p.slug, p.title);
  }

  return (
    <section className="space-y-4">
      <div className="px-1">
        <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
          <Quote className="size-3.5" aria-hidden="true" />
          Client Testimonials
        </p>
        <h2 className="mt-1 text-2xl font-medium tracking-[-0.025em] text-[#0E1318] sm:text-3xl">
          Trusted by project owners
        </h2>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const stars = Math.min(5, Math.max(1, item.rating || 5));
          const subtitle = [item.client_role, item.company_name, item.location]
            .filter((part): part is string => Boolean(part && part.trim().length > 0))
            .join(' \u00b7 ');
          const projectTitle = item.project_slug
            ? projectMap.get(item.project_slug) ?? null
            : null;

          return (
            <article
              key={item.id}
              className="ee-glass-strong relative flex flex-col justify-between overflow-hidden rounded-[1.5rem] p-5 sm:p-6"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 size-24 rounded-bl-full bg-brand-gold/10"
              />

              <div className="relative space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-0.5 text-brand-gold"
                    aria-label={`${stars} out of 5 stars`}
                  >
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={`size-3.5 ${
                          idx < stars ? 'fill-brand-gold text-brand-gold' : 'text-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <Quote className="size-4 text-brand-gold/60" aria-hidden="true" />
                </div>

                <p className="text-sm leading-relaxed text-[#0E1318]/90">
                  &ldquo;{item.quote}&rdquo;
                </p>
              </div>

              <div className="relative mt-5 flex items-center gap-3 border-t border-slate-200/80 pt-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#0E1318] text-xs font-bold text-brand-gold">
                  {getInitials(item.client_name)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#0E1318]">
                    {item.client_name}
                  </p>
                  {subtitle ? (
                    <p className="truncate text-[11px] text-slate-500">{subtitle}</p>
                  ) : null}
                  {item.project_slug && projectTitle ? (
                    <Link
                      href={`/projects/${item.project_slug}`}
                      className="mt-0.5 inline-block text-[11px] font-semibold text-[#9A7210] hover:underline"
                    >
                      {projectTitle} &rarr;
                    </Link>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}