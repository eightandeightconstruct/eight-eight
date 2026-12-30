import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { InquiriesWorkbench } from '@/features/inquiries/components/inquiries-workbench';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { ContactInquiryRow, QuotationRequestRow } from '@/types/dashboard';

export const metadata: Metadata = {
  title: 'Website Inquiries',
};

export const instant = false;

async function InquiriesContent() {
  const { profile, permissions } = await requireRoleForPage(['CEO', 'ADMIN']);
  const supabase = await createClient();

  const [quotesRes, contactsRes] = await Promise.all([
    supabase
      .from('quotation_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('contact_inquiries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <PageHeader
          title="Public Website Inquiries & Quotation Requests"
          description="Live intake queue from /request-quotation and /contact on the public Eight&Eight website."
        />
        <InquiriesWorkbench
          initialQuotations={(quotesRes.data ?? []) as QuotationRequestRow[]}
          initialContacts={(contactsRes.data ?? []) as ContactInquiryRow[]}
        />
      </div>
    </PortalShell>
  );
}

export default function InquiriesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={4} />
        </div>
      }
    >
      <InquiriesContent />
    </Suspense>
  );
}