import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { BillingSettingsForm } from '@/features/settings/components/billing-settings-form';
import { isMissingBillingTableError } from '@/lib/document-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { CompanyBillingSettingsRow } from '@/types/documents';

export const metadata: Metadata = {
  title: 'Billing & Invoice Settings',
};

export const instant = false;

async function BillingSettingsContent() {
  const { profile, permissions } = await requireRoleForPage(['CEO']);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('company_billing_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  const missingTable = isMissingBillingTableError(error?.code);
  const settings = missingTable
    ? null
    : ((data ?? null) as CompanyBillingSettingsRow | null);

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/portal/settings"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-navy hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Settings
          </Link>
          <Link
            href="/portal/invoices"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-navy hover:underline"
          >
            Open Invoices &amp; Quotes
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <PageHeader
          title="Billing & Invoice Defaults"
          description="Set the default company header, registration numbers, bank transfer details, VAT rate, and signatory used on new quotations, invoices, and receipts. Existing issued documents keep their locked snapshot, and drafts remain editable."
        />

        {missingTable ? (
          <Card className="border-amber-300 bg-amber-50">
            <CardContent className="flex items-start gap-3 py-5 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">Phase 12 migration not applied yet</p>
                <p>
                  Run{' '}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">
                    supabase/migrations/20261229000012_phase12_invoices_quotes.sql
                  </code>{' '}
                  in Supabase SQL Editor, then refresh this page.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <BillingSettingsForm
            initialSettings={settings}
            ceoFullName={profile.full_name}
          />
        )}
      </div>
    </PortalShell>
  );
}

export default function BillingSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <BillingSettingsContent />
    </Suspense>
  );
}