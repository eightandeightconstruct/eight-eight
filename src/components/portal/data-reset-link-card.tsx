import Link from 'next/link';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';

export async function DataResetLinkCard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('role_code')
    .eq('id', user.id)
    .single();

  if (profile?.role_code !== 'CEO') return null;

  return (
    <Link
      href="/portal/settings/data-reset"
      className="group mt-6 flex items-center justify-between gap-4 rounded-3xl border border-red-200/80 bg-white/85 p-5 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-red-300 hover:bg-white"
    >
      <div className="flex items-start gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-700 ring-1 ring-red-200/80">
          <AlertTriangle className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-red-700">
            CEO Only &middot; Danger Zone
          </p>
          <h3 className="mt-0.5 text-base font-bold text-[#0E1318]">
            Go-Live Data Cleanup (Reset Test Data)
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Clear demo operational records, optional test staff, or portal uploads before launch.
          </p>
        </div>
      </div>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#0E1318] text-brand-gold transition-transform group-hover:translate-x-0.5">
        <ArrowRight className="size-4" aria-hidden="true" />
      </span>
    </Link>
  );
}