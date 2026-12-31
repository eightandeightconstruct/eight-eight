import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ResetTestDataPanel } from '@/components/portal/reset-test-data-panel';

export const metadata: Metadata = {
  title: 'Data Reset',
};

export default async function DataResetPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/portal/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'CEO') {
    redirect('/portal/dashboard');
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div>
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-red-700">
          CEO Administration
        </p>
        <h1 className="mt-1 text-2xl font-bold text-brand-navy">
          Go-Live Data Cleanup
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Use this once when transitioning from testing to real Eight&amp;Eight operations.
        </p>
      </div>

      <ResetTestDataPanel />
    </div>
  );
}