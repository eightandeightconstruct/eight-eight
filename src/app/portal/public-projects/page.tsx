import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Lock } from 'lucide-react';
import { LoadingState } from '@/components/shared/loading-state';
import { PublicProjectsWorkbench } from '@/features/public-projects/components/public-projects-workbench';
import { getInternalProjectPickerOptions } from '@/lib/internal-project-picker';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import { getAllPublicProjectsForPortal } from '@/lib/public-projects';
import { parsePublicProjectDraft } from '@/lib/public-projects-draft';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Public Portfolio',
};

type SearchParamsMap = Record<string, string | string[] | undefined>;

async function PublicProjectsGate({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<SearchParamsMap>;
}) {
  let roleCode: 'CEO' | 'ADMIN' | 'SITE_SUPERVISOR';
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    roleCode = session.profile.role_code;
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return (
        <div className="mx-auto max-w-xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <Lock className="mx-auto size-8 text-amber-700" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Management Access Only</h1>
          <p className="mt-1 text-xs text-slate-600">
            Only the CEO and Admin can publish or update public showcase projects.
          </p>
        </div>
      );
    }
    throw err;
  }

  const resolvedParams = await searchParamsPromise;
  const initialDraft = parsePublicProjectDraft(resolvedParams);

  const [{ items, setupRequired, setupError }, picker] = await Promise.all([
    getAllPublicProjectsForPortal(),
    getInternalProjectPickerOptions(),
  ]);

  const photoCounts: Record<string, number> = {};
  if (!setupRequired) {
    try {
      const supabase = await createClient();
      const { data: mediaRows } = await supabase
        .from('website_media')
        .select('project_slug')
        .not('project_slug', 'is', null);

      if (Array.isArray(mediaRows)) {
        for (const row of mediaRows) {
          const slug = (row as { project_slug?: string | null }).project_slug;
          if (slug) {
            photoCounts[slug] = (photoCounts[slug] ?? 0) + 1;
          }
        }
      }
    } catch {
      // Non-fatal: photo counts just stay at 0
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
          Public Website &middot; Portfolio
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#0f2342] sm:text-3xl">
          Public Portfolio Projects
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Pull safe details from an internal project or create a standalone showcase for the live website.
        </p>
      </div>

      <PublicProjectsWorkbench
        key={initialDraft?.slug || 'new'}
        initialItems={items}
        initialDraft={initialDraft}
        internalProjects={picker.options}
        internalProjectsError={picker.error}
        photoCounts={photoCounts}
        canDelete={roleCode === 'CEO'}
        setupRequired={setupRequired}
        setupError={setupError}
      />
    </div>
  );
}

export default function PortalPublicProjectsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsMap>;
}) {
  return (
    <Suspense fallback={<LoadingState rows={4} />}>
      <PublicProjectsGate searchParamsPromise={searchParams} />
    </Suspense>
  );
}