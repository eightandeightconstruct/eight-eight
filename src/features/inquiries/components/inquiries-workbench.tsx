'use client';
import { formatNigeriaDateTime } from '@/lib/datetime';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Inbox, Mail, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/empty-state';
import {
  updateContactInquiryStatusAction,
  updateQuotationRequestStatusAction,
} from '@/features/inquiries/actions';
import type {
  ContactInquiryRow,
  ContactInquiryStatus,
  QuotationRequestRow,
  QuotationRequestStatus,
} from '@/types/dashboard';
import { cn } from '@/lib/utils';

const CONTACT_STATUSES: readonly ContactInquiryStatus[] = ['new', 'reviewed', 'archived'];
const QUOTE_STATUSES: readonly QuotationRequestStatus[] = [
  'new',
  'reviewing',
  'quoted',
  'closed',
];

export function InquiriesWorkbench({
  initialQuotations,
  initialContacts,
}: {
  initialQuotations: QuotationRequestRow[];
  initialContacts: ContactInquiryRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'quotations' | 'contacts'>('quotations');
  const [quotations, setQuotations] = useState(initialQuotations);
  const [contacts, setContacts] = useState(initialContacts);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleQuoteStatus(id: string, status: QuotationRequestStatus) {
    setBusyId(id);
    const result = await updateQuotationRequestStatusAction({ id, status });
    setBusyId(null);
    if (!result.ok) {
      toast.error(result.error ?? 'Could not update status.');
      return;
    }
    setQuotations((prev) =>
      prev.map((row) => (row.id === id ? { ...row, status } : row))
    );
    toast.success(`Quotation request marked as ${status}.`);
    router.refresh();
  }

  async function handleContactStatus(id: string, status: ContactInquiryStatus) {
    setBusyId(id);
    const result = await updateContactInquiryStatusAction({ id, status });
    setBusyId(null);
    if (!result.ok) {
      toast.error(result.error ?? 'Could not update status.');
      return;
    }
    setContacts((prev) =>
      prev.map((row) => (row.id === id ? { ...row, status } : row))
    );
    toast.success(`Contact inquiry marked as ${status}.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('quotations')}
          className={cn(
            'inline-flex h-10 items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors',
            tab === 'quotations'
              ? 'border-brand-navy bg-brand-navy text-white'
              : 'border-border bg-white text-brand-charcoal hover:bg-secondary'
          )}
        >
          <span>Quotation Requests</span>
          <span
            className={cn(
              'rounded px-1.5 py-0.5 text-xs',
              tab === 'quotations' ? 'bg-white/15 text-white' : 'bg-secondary text-muted-foreground'
            )}
          >
            {quotations.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('contacts')}
          className={cn(
            'inline-flex h-10 items-center gap-2 rounded-md border px-4 text-sm font-semibold transition-colors',
            tab === 'contacts'
              ? 'border-brand-navy bg-brand-navy text-white'
              : 'border-border bg-white text-brand-charcoal hover:bg-secondary'
          )}
        >
          <span>Contact Inquiries</span>
          <span
            className={cn(
              'rounded px-1.5 py-0.5 text-xs',
              tab === 'contacts' ? 'bg-white/15 text-white' : 'bg-secondary text-muted-foreground'
            )}
          >
            {contacts.length}
          </span>
        </button>
      </div>

      {tab === 'quotations' ? (
        quotations.length === 0 ? (
          <EmptyState
            icon={<Inbox className="size-5" aria-hidden="true" />}
            title="No quotation requests yet"
            description="Submissions from /request-quotation on the public website appear here immediately."
          />
        ) : (
          <div className="space-y-4">
            {quotations.map((row) => (
              <Card key={row.id} className="border-border">
                <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">{row.full_name}</CardTitle>
                      {row.company ? (
                        <Badge variant="outline" className="text-xs">
                          {row.company}
                        </Badge>
                      ) : null}
                      <Badge
                        variant="outline"
                        className="border-brand-gold/50 bg-brand-gold-soft text-xs font-semibold text-brand-navy"
                      >
                        {row.service_category}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Location: {row.project_location} &middot; Received{' '}
                      {formatNigeriaDateTime(row.created_at)}
                    </p>
                  </div>
                  <select
                    aria-label={`Status for ${row.full_name}`}
                    disabled={busyId === row.id}
                    value={row.status}
                    onChange={(e) =>
                      void handleQuoteStatus(
                        row.id,
                        e.target.value as QuotationRequestStatus
                      )
                    }
                    className="h-9 rounded-md border border-input bg-white px-3 text-xs font-semibold uppercase text-brand-navy"
                  >
                    {QUOTE_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p className="leading-relaxed text-brand-charcoal">{row.project_scope}</p>
                  <div className="flex flex-wrap gap-4 border-t border-border pt-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="size-3.5" aria-hidden="true" />
                      {row.email}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3.5" aria-hidden="true" />
                      {row.phone}
                    </span>
                    {row.estimated_budget ? <span>Budget: {row.estimated_budget}</span> : null}
                    {row.target_timeline ? <span>Timeline: {row.target_timeline}</span> : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : contacts.length === 0 ? (
        <EmptyState
          icon={<Inbox className="size-5" aria-hidden="true" />}
          title="No contact inquiries yet"
          description="Submissions from /contact on the public website appear here immediately."
        />
      ) : (
        <div className="space-y-4">
          {contacts.map((row) => (
            <Card key={row.id} className="border-border">
              <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">{row.subject}</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    From {row.full_name} &middot; {formatNigeriaDateTime(row.created_at)}
                  </p>
                </div>
                <select
                  aria-label={`Status for ${row.subject}`}
                  disabled={busyId === row.id}
                  value={row.status}
                  onChange={(e) =>
                    void handleContactStatus(
                      row.id,
                      e.target.value as ContactInquiryStatus
                    )
                  }
                  className="h-9 rounded-md border border-input bg-white px-3 text-xs font-semibold uppercase text-brand-navy"
                >
                  {CONTACT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="leading-relaxed text-brand-charcoal">{row.message}</p>
                <div className="flex flex-wrap gap-4 border-t border-border pt-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Mail className="size-3.5" aria-hidden="true" />
                    {row.email}
                  </span>
                  {row.phone ? (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3.5" aria-hidden="true" />
                      {row.phone}
                    </span>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}