import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PublicProjectsWorkbench } from '@/features/public-projects/components/public-projects-workbench';
import type { ProjectPhotoSummary } from '@/features/public-projects/components/quick-project-photo-uploader';
import { getInternalProjectPickerOptions } from '@/lib/internal-project-picker';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { getAllPublicProjectsForPortal } from '@/lib/public-projects';
import { parsePublicProjectDraft } from '@/lib/public-projects-draft';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Public Portfolio',
};

export const instant = false;

type SearchParamsMap = Record<string, string | string[] | undefined>;

async function PublicProjectsGate({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<SearchParamsMap>;
}) {
  const session = await requireRoleForPage(['CEO', 'ADMIN']);
  const { profile, permissions } = session;

  const resolvedParams = await searchParamsPromise;
  const initialDraft = parsePublicProjectDraft(resolvedParams);

  const [{ items, setupRequired, setupError }, picker] = await Promise.all([
    getAllPublicProjectsForPortal(),
    getInternalProjectPickerOptions(),
  ]);

  const photoCounts: Record<string, number> = {};
  const photosBySlug: Record<string, ProjectPhotoSummary[]> = {};

  if (!setupRequired) {
    try {
      const supabase = await createClient();
      const { data: mediaRows } = await supabase
        .from('website_media')
        .select('id, title, public_url, media_type, is_published, project_slug')
        .not('project_slug', 'is', null)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });

      if (Array.isArray(mediaRows)) {
        for (const row of mediaRows) {
          const r = row as {
            id: string;
            title: string;
            public_url: string;
            media_type: 'image' | 'video';
            is_published: boolean;
            project_slug?: string | null;
          };
          if (!r.project_slug) continue;
          photoCounts[r.project_slug] = (photoCounts[r.project_slug] ?? 0) + 1;
          const bucket = photosBySlug[r.project_slug] ?? (photosBySlug[r.project_slug] = []);
          bucket.push({
            id: r.id,
            title: r.title,
            public_url: r.public_url,
            media_type: r.media_type,
            is_published: r.is_published,
          });
        }
      }
    } catch {
      // Non-fatal: photo counts stay at 0
    }
  }

  const canManageMedia =
    profile.role_code === 'CEO' || Boolean(permissions['website.manage_media']);

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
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
          photosBySlug={photosBySlug}
          currentUserId={session.userId}
          canManageMedia={canManageMedia}
          canDelete={profile.role_code === 'CEO'}
          setupRequired={setupRequired}
          setupError={setupError}
        />
      </div>
    </PortalShell>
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