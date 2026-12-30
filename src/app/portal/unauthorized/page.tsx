import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Access Denied',
};

export default function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md border-border text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-red-50 text-red-700">
            <ShieldAlert className="size-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl">403 — Access Denied</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Your current role or enabled permissions do not allow access to this section.
          </p>
          <Link
            href="/portal/dashboard"
            className="inline-flex h-10 items-center justify-center rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light"
          >
            Return to Dashboard
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}