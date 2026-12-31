import Link from 'next/link';
import { ArrowRight, Building2, Hammer } from 'lucide-react';
import { siteConfig } from '@/config/site';
import { getPublishedPublicProjects } from '@/lib/public-projects';

export function HomeProjectsFallback() {
  return (
    <section className="grid gap-4 md:grid-cols-2" aria-hidden="true">
      <div className="ee-glass h-52 animate-pulse rounded-[1.75rem]" />
      <div className="ee-glass h-52 animate-pulse rounded-[1.75rem]" />
    </section>
  );
}

export async function HomeProjectsSnapshot() {
  const projects = await getPublishedPublicProjects();
  const completedProjects = projects.filter((p) => p.status === 'Completed');
  const ongoingProjects = projects.filter((p) => p.status === 'Ongoing');

  return (
    <section className="grid gap-4 md:grid-cols-2">
      <article className="ee-glass-strong flex flex-col justify-between rounded-[1.75rem] p-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-slate-900/5 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#0E1318]">
              <Building2 className="size-3.5 text-[#9A7210]" aria-hidden="true" />
              Last Work
            </span>
            {completedProjects.length > 0 ? (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                {completedProjects.length} Done
              </span>
            ) : null}
          </div>

          {completedProjects.length > 0 ? (
            <div className="space-y-2.5">
              {completedProjects.slice(0, 2).map((project) => (
                <Link
                  key={project.slug}
                  href={`/projects/${project.slug}`}
                  className="block rounded-2xl border border-slate-200/80 bg-white/80 p-3.5 transition-colors hover:border-brand-gold/60 hover:bg-white"
                >
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#9A7210]">
                    {project.category} &middot; {project.location}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-[#0E1318]">
                    {project.title}
                  </h3>
                </Link>
              ))}
            </div>
          ) : (
            <div>
              <h3 className="text-xl font-medium text-[#0E1318]">
                Completed handovers
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Recent builds &amp; site gallery.
              </p>
            </div>
          )}
        </div>

        <Link
          href={siteConfig.routes.projects}
          className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#0E1318] hover:text-[#9A7210]"
        >
          View portfolio
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </article>

      <article className="ee-glass-strong flex flex-col justify-between rounded-[1.75rem] p-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-100/85 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-900">
              <span className="ee-pulse-dot size-1.5 rounded-full bg-amber-600" />
              Current Project
            </span>
            {ongoingProjects.length > 0 ? (
              <span className="rounded-full bg-[#0E1318] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-brand-gold">
                {ongoingProjects.length} Active
              </span>
            ) : (
              <Hammer className="size-4 text-[#9A7210]" aria-hidden="true" />
            )}
          </div>

          {ongoingProjects.length > 0 ? (
            <div className="space-y-2.5">
              {ongoingProjects.slice(0, 2).map((project) => (
                <Link
                  key={project.slug}
                  href={`/projects/${project.slug}`}
                  className="block rounded-2xl border border-slate-200/80 bg-white/80 p-3.5 transition-colors hover:border-brand-gold/60 hover:bg-white"
                >
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#9A7210]">
                    {project.category} &middot; {project.location}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-[#0E1318]">
                    {project.title}
                  </h3>
                </Link>
              ))}
            </div>
          ) : (
            <div>
              <h3 className="text-xl font-medium text-[#0E1318]">
                Active sites
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Live photos publish straight from site.
              </p>
            </div>
          )}
        </div>

        <Link
          href={siteConfig.routes.bookCall}
          className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#0E1318] hover:text-[#9A7210]"
        >
          Book live walkthrough
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </article>
    </section>
  );
}