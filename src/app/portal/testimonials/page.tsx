import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { TestimonialsWorkbench } from '@/features/testimonials/components/testimonials-workbench';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { getAllPublicProjectsForPortal } from '@/lib/public-projects';
import { createClient } from '@/lib/supabase/server';
import type { TestimonialItem } from '@/types/testimonials';

export const metadata: Metadata = {
  title: 'Testimonials (CEO Only)',
};

export const instant = false;

async function TestimonialsGate() {
  const { profile, permissions } = await requireRoleForPage(['CEO']);

  const supabase = await createClient();
  const [{ data, error }, { items: projectRows }] = await Promise.all([
    supabase
      .from('testimonials')
      .select(
        'id, client_name, client_role, company_name, location, quote, rating, project_slug, sort_order, is_published, is_featured, created_by, created_at, updated_at'
      )
      .order('is_featured', { ascending: false })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
    getAllPublicProjectsForPortal(),
  ]);

  const setupRequired = Boolean(error);
  const items = (!error && Array.isArray(data) ? data : []) as TestimonialItem[];
  const projectOptions = projectRows.map((p) => ({
    slug: p.slug,
    title: p.title,
  }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7210]">
            Public Website &middot; CEO Only
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#0f2342] sm:text-3xl">
            Client Testimonials
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Add verified client reviews to showcase on the homepage below your site photos.
          </p>
        </div>

        <TestimonialsWorkbench
          initialItems={items}
          projectOptions={projectOptions}
          setupRequired={setupRequired}
          setupError={error?.message ?? null}
        />
      </div>
    </PortalShell>
  );
}

export default function PortalTestimonialsPage() {
  return (
    <Suspense fallback={<LoadingState rows={4} />}>
      <TestimonialsGate />
    </Suspense>
  );
}