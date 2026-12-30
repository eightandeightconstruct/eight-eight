'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Building2 } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ProjectCard } from '@/components/website/project-card';
import type { PublicProject, PublicProjectStatus } from '@/config/company';
import { cn } from '@/lib/utils';

const FILTERS: readonly ('All' | PublicProjectStatus)[] = [
  'All',
  'Planning',
  'Ongoing',
  'Completed',
  'Suspended',
];

export function ProjectsBrowser({
  projects,
}: {
  projects: readonly PublicProject[];
}) {
  const [status, setStatus] = useState<'All' | PublicProjectStatus>('All');

  const filtered =
    status === 'All'
      ? projects
      : projects.filter((project) => project.status === status);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter projects by status">
        {FILTERS.map((filter) => {
          const active = status === filter;
          const count =
            filter === 'All'
              ? projects.length
              : projects.filter((p) => p.status === filter).length;
          return (
            <button
              key={filter}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatus(filter)}
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-md border px-3.5 text-sm font-medium transition-colors',
                active
                  ? 'border-brand-navy bg-brand-navy text-white'
                  : 'border-border bg-white text-brand-charcoal hover:bg-secondary'
              )}
            >
              <span>{filter}</span>
              <span
                className={cn(
                  'rounded px-1.5 py-0.5 text-xs',
                  active ? 'bg-white/15 text-white' : 'bg-secondary text-muted-foreground'
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="size-5" aria-hidden="true" />}
          title={
            projects.length === 0
              ? 'Verified project portfolio awaiting upload'
              : `No ${status.toLowerCase()} projects published`
          }
          description={
            projects.length === 0
              ? 'Only confirmed Eight&Eight project details and approved photographs appear here. Confidential project records remain private inside the portal.'
              : 'Switch status tabs to inspect other published projects.'
          }
          action={
            <Link
              href="/request-quotation"
              className="inline-flex h-10 items-center rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light"
            >
              Discuss a project
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project) => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}