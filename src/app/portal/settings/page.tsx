import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AlertTriangle, ArrowRight, Receipt, ShieldCheck } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ProfileSettingsForm } from '@/features/settings/components/profile-settings-form';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { ROLE_LABELS } from '@/types/roles';

export const metadata: Metadata = {
  title: 'Portal Settings',
};

export const instant = false;

async function SettingsContent() {
  const { profile, permissions } = await requireRoleForPage([
    'CEO',
    'ADMIN',
    'SITE_SUPERVISOR',
  ]);

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="max-w-4xl space-y-8">
        <PageHeader
          title="Settings"
          description="Update your personal details and view your role settings."
        />

        <Card className="border-border">
          <CardHeader>
            <CardTitle className="text-base">Your Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <ProfileSettingsForm
              initialFullName={profile.full_name}
              initialPhone={profile.phone ?? ''}
            />

            <div className="grid gap-4 border-t border-border pt-5 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">Email</p>
                <p className="font-medium text-brand-navy">{profile.email}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Official Role</p>
                <p className="font-medium text-brand-navy">
                  {ROLE_LABELS[profile.role_code]}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Job Title</p>
                <p className="font-medium text-brand-navy">
                  {profile.job_title || 'Not set'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {profile.role_code === 'CEO' ? (
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="border-brand-gold/40 bg-brand-gold-soft/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="size-5 text-brand-navy" aria-hidden="true" />
                  Admin Permission Management
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-muted-foreground">
                <p>
                  Enable or disable granular financial, document, procurement, and
                  inventory permissions for Admin accounts. All changes log automatically.
                </p>
                <Link
                  href="/portal/settings/permissions"
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light"
                >
                  Open Permission Console
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </CardContent>
            </Card>

            <Card className="border-border bg-white">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Receipt className="size-5 text-brand-navy" aria-hidden="true" />
                  Billing &amp; Invoice Defaults
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-muted-foreground">
                <p>
                  Configure your company header, RC/TIN, bank transfer details, default
                  VAT rate, payment terms, and signatory for quotes, invoices, and
                  receipts. Still editable per draft.
                </p>
                <Link
                  href="/portal/settings/billing"
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light"
                >
                  Configure Billing Details
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </CardContent>
            </Card>
            <Card className="border-red-200/80 bg-red-50/60 md:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-red-900">
                  <AlertTriangle className="size-5 text-red-700" aria-hidden="true" />
                  Go-Live Data Cleanup (Reset Test Data)
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <p>
                  CEO only. Clear demo operational records, optional test staff accounts,
                  or portal uploads before going live.
                </p>
                <Link
                  href="/portal/settings/data-reset"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-800"
                >
                  Open Data Cleanup
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    </PortalShell>
  );
}

export default function PortalSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={3} />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}