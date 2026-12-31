import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Lock } from 'lucide-react';
import { LoadingState } from '@/components/shared/loading-state';
import { TestimonialsWorkbench } from '@/features/testimonials/components/testimonials-workbench';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import { getAllPublicProjectsForPortal } from '@/lib/public-projects';
import { createClient } from '@/lib/supabase/server';
import type { TestimonialItem } from '@/types/testimonials';

export const metadata: Metadata = {
  title: 'Testimonials (CEO Only)',
};

async function TestimonialsGate() {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return (
        <div className="mx-auto max-w-xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <Lock className="mx-auto size-8 text-amber-700" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">CEO Access Only</h1>
          <p className="mt-1 text-xs text-slate-600">
            Only the CEO can add, edit, publish, or delete client testimonials on Eight&amp;Eight.
          </p>
        </div>
      );
    }
    throw err;
  }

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
  );
}

export default function PortalTestimonialsPage() {
  return (
    <Suspense fallback={<LoadingState rows={4} />}>
      <TestimonialsGate />
    </Suspense>
  );
}