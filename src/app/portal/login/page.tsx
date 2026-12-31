import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/components/shared/brand-mark';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { LoginForm } from '@/features/auth/components/login-form';
import { isSupabaseConfigured } from '@/lib/supabase/env';

export const metadata: Metadata = {
  title: 'Staff Portal Login',
};

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();

  return (
    <Card className="w-full max-w-md border-border shadow-sm">
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto">
          <BrandMark tone="dark" />
        </div>
        <CardTitle className="pt-2 text-xl">Internal Management Portal</CardTitle>
        <p className="text-sm text-muted-foreground">
          Authorized access for CEO, Admin, and Site Supervisors only.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {!configured ? (
          <div className="flex items-start gap-2.5 rounded-md border border-brand-gold/50 bg-brand-gold-soft px-3.5 py-3 text-xs text-brand-navy">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Supabase setup required</p>
              <p>
                Replace the placeholder values in <code>.env.local</code> with your real
                Supabase URL and publishable/secret keys, then run the Phase 03 SQL
                migration and restart <code>pnpm dev</code>.
              </p>
            </div>
          </div>
        ) : null}

        {params.error === 'auth_callback_failed' ? (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            The sign-in or password reset link was invalid or expired. Try again.
          </div>
        ) : null}

        <LoginForm nextPath={params.next} disabled={!configured} />

        <div className="border-t border-border pt-4 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-brand-navy"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to Eight&amp;Eight public website
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function PortalLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-brand-navy px-4 pt-[calc(2rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] sm:py-12">
      <Suspense fallback={<Skeleton className="h-[420px] w-full max-w-md rounded-xl bg-white/10" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}