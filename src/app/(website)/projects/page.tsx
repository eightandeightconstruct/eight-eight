import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/page-header';
import { ProjectsBrowser } from '@/components/website/projects-browser';
import { ProjectMediaShowcase } from '@/components/website/website-media-slots';
import { PUBLIC_PROJECTS } from '@/config/company';

export const metadata: Metadata = {
  title: 'Projects',
};

export default function ProjectsPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        title="Project Portfolio"
        description="Public showcase of verified Eight&Eight projects across Planning, Ongoing, Completed, and Suspended statuses."
      />
      <ProjectsBrowser projects={PUBLIC_PROJECTS} />
      <Suspense fallback={null}>
        <ProjectMediaShowcase />
      </Suspense>
    </div>
  );
}