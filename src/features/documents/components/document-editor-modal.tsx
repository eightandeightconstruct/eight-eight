'use client';

import { useEffect, useState, useTransition, type FormEvent } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  saveInvoiceDraftAction,
  saveQuotationDraftAction,
} from '@/features/documents/actions';
import { computeDocumentTotals } from '@/lib/document-utils';
import type {
  CompanyBillingSettingsRow,
  InvoiceView,
  QuotationView,
} from '@/types/documents';

export interface EditorProjectOption {
  id: string;
  code: string;
  name: string;
  clientName: string;
}

export interface QuotePrefill {
  title: string;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  clientPhone: string;
  clientAddress: string;
  projectId: string;
  quotationRequestId: string;
  notes: string;
}

interface LineItemDraft {
  key: string;
  description: string;
  unit: string;
  quantity: string;
  unitPriceNgn: string;
}

interface DocumentEditorModalProps {
  kind: 'invoice' | 'quotation';
  settings: CompanyBillingSettingsRow | null;
  projects: EditorProjectOption[];
  existingInvoice?: InvoiceView | null;
  existingQuotation?: QuotationView | null;
  prefillQuote?: QuotePrefill | null;
  defaultProjectId?: string;
  defaultSignatoryName: string;
  onClose: () => void;
  onSaved: (saved: { id: string; code: string; kind: 'invoice' | 'quotation' }) => void;
}

const INPUT_CLASS =
  'h-9 w-full rounded-md border border-border bg-white px-2.5 text-sm text-brand-navy placeholder:text-muted-foreground/70 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/15';

const TEXTAREA_CLASS =
  'min-h-[76px] w-full rounded-md border border-border bg-white px-2.5 py-2 text-sm text-brand-navy placeholder:text-muted-foreground/70 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/15';

const LABEL_CLASS = 'block text-xs font-semibold text-brand-navy mb-1';

function todayWatIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDaysIso(baseDate: string, days: number): string {
  const d = new Date(`${baseDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return baseDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatMoney(amount: number, currency = 'NGN'): string {
  const code = currency.trim().toUpperCase() || 'NGN';
  try {
    return `${code} ${new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)}`;
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}

function buildInitialItems(
  kind: 'invoice' | 'quotation',
  existingInvoice?: InvoiceView | null,
  existingQuotation?: QuotationView | null
): LineItemDraft[] {
  if (kind === 'invoice' && existingInvoice && existingInvoice.items.length > 0) {
    return existingInvoice.items.map((item, idx) => ({
      key: `inv-${item.id}-${idx}`,
      description: item.description,
      unit: item.unit,
      quantity: String(Number(item.quantity)),
      unitPriceNgn: String(Number(item.unit_price_ngn)),
    }));
  }
  if (kind === 'quotation' && existingQuotation && existingQuotation.items.length > 0) {
    return existingQuotation.items.map((item, idx) => ({
      key: `quo-${item.id}-${idx}`,
      description: item.description,
      unit: item.unit,
      quantity: String(Number(item.quantity)),
      unitPriceNgn: String(Number(item.unit_price_ngn)),
    }));
  }
  return [
    {
      key: 'line-0',
      description: '',
      unit: 'Item',
      quantity: '1',
      unitPriceNgn: '',
    },
  ];
}

export function DocumentEditorModal({
  kind,
  settings,
  projects,
  existingInvoice,
  existingQuotation,
  prefillQuote,
  defaultProjectId,
  defaultSignatoryName,
  onClose,
  onSaved,
}: DocumentEditorModalProps) {
  const [isPending, startTransition] = useTransition();
  const isEditing = kind === 'invoice' ? Boolean(existingInvoice) : Boolean(existingQuotation);
  const existing = kind === 'invoice' ? existingInvoice : existingQuotation;
  const currency = existing?.currency || settings?.default_currency || 'NGN';
  const today = todayWatIso();

  const [title, setTitle] = useState(
    existing?.title ?? (kind === 'quotation' ? prefillQuote?.title ?? '' : '')
  );
  const [clientName, setClientName] = useState(
    existing?.client_name ?? (kind === 'quotation' ? prefillQuote?.clientName ?? '' : '')
  );
  const [clientCompany, setClientCompany] = useState(
    existing?.client_company ?? (kind === 'quotation' ? prefillQuote?.clientCompany ?? '' : '')
  );
  const [clientEmail, setClientEmail] = useState(
    existing?.client_email ?? (kind === 'quotation' ? prefillQuote?.clientEmail ?? '' : '')
  );
  const [clientPhone, setClientPhone] = useState(
    existing?.client_phone ?? (kind === 'quotation' ? prefillQuote?.clientPhone ?? '' : '')
  );
  const [clientAddress, setClientAddress] = useState(
    existing?.client_address ?? (kind === 'quotation' ? prefillQuote?.clientAddress ?? '' : '')
  );
  const [projectId, setProjectId] = useState(
    existing?.project_id ??
      (kind === 'quotation' ? prefillQuote?.projectId ?? '' : '') ??
      defaultProjectId ??
      ''
  );
  const [issueDate, setIssueDate] = useState(existing?.issue_date ?? today);
  const [secondaryDate, setSecondaryDate] = useState(
    kind === 'invoice'
      ? existingInvoice?.due_date ?? addDaysIso(today, 14)
      : existingQuotation?.valid_until ?? addDaysIso(today, 30)
  );

  const [items, setItems] = useState<LineItemDraft[]>(() =>
    buildInitialItems(kind, existingInvoice, existingQuotation)
  );
  const [nextLineSeq, setNextLineSeq] = useState(1);

  const [discountInput, setDiscountInput] = useState(
    existing ? String(Number(existing.discount_ngn ?? 0)) : '0'
  );
  const [vatRateInput, setVatRateInput] = useState(
    existing
      ? String(Number(existing.vat_rate ?? 0))
      : String(Number(settings?.default_vat_rate ?? 0))
  );
  const [terms, setTerms] = useState(
    kind === 'invoice'
      ? existingInvoice?.payment_terms ?? settings?.default_payment_terms ?? ''
      : existingQuotation?.terms_and_conditions ?? settings?.default_payment_terms ?? ''
  );
  const [notes, setNotes] = useState(
    existing?.notes ??
      (kind === 'quotation'
        ? prefillQuote?.notes ?? settings?.default_footer_note ?? ''
        : settings?.default_footer_note ?? '')
  );

  // Per-document editable header/bank snapshot
  const [showHeaderOverride, setShowHeaderOverride] = useState(false);
  const [sellerName, setSellerName] = useState(
    existing?.seller_name ?? settings?.company_name ?? 'Eight & Eight'
  );
  const [sellerTagline, setSellerTagline] = useState(
    existing?.seller_tagline ?? settings?.tagline ?? ''
  );
  const [sellerRcNumber, setSellerRcNumber] = useState(
    existing?.seller_rc_number ?? settings?.rc_number ?? ''
  );
  const [sellerTaxId, setSellerTaxId] = useState(
    existing?.seller_tax_id ?? settings?.tax_id ?? ''
  );
  const [sellerAddress, setSellerAddress] = useState(
    existing?.seller_address ?? settings?.address ?? ''
  );
  const [sellerPhone, setSellerPhone] = useState(
    existing?.seller_phone ?? settings?.phone ?? ''
  );
  const [sellerEmail, setSellerEmail] = useState(
    existing?.seller_email ?? settings?.email ?? ''
  );
  const [sellerWebsite, setSellerWebsite] = useState(
    existing?.seller_website ?? settings?.website ?? ''
  );
  const [bankName, setBankName] = useState(
    existing?.bank_name ?? settings?.bank_name ?? ''
  );
  const [bankAccountName, setBankAccountName] = useState(
    existing?.bank_account_name ?? settings?.account_name ?? ''
  );
  const [bankAccountNumber, setBankAccountNumber] = useState(
    existing?.bank_account_number ?? settings?.account_number ?? ''
  );
  const [bankSortCode, setBankSortCode] = useState(
    existing?.bank_sort_code ?? settings?.sort_code ?? ''
  );
  const [signatoryName, setSignatoryName] = useState(
    existing?.signatory_name ??
      settings?.default_signatory_name ??
      defaultSignatoryName
  );
  const [signatoryTitle, setSignatoryTitle] = useState(
    existing?.signatory_title ??
      settings?.default_signatory_title ??
      'Chief Executive Officer'
  );

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isPending) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPending, onClose]);

  const parsedItems = items.map((line) => ({
    description: line.description.trim(),
    unit: line.unit.trim() || 'Item',
    quantity: Number(line.quantity),
    unitPriceNgn: Number(line.unitPriceNgn),
  }));

  const discountVal = Number(discountInput) || 0;
  const vatRateVal = Number(vatRateInput) || 0;
  const totals = computeDocumentTotals(parsedItems, discountVal, vatRateVal);

  function handleProjectChange(nextId: string) {
    setProjectId(nextId);
    if (!nextId) return;
    const match = projects.find((p) => p.id === nextId);
    if (match && !clientName.trim() && match.clientName.trim()) {
      setClientName(match.clientName.trim());
    }
  }

  function updateItem(key: string, field: keyof Omit<LineItemDraft, 'key'>, value: string) {
    setItems((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    );
  }

  function addLineItem() {
    const seq = nextLineSeq;
    setNextLineSeq(seq + 1);
    setItems((prev) => [
      ...prev,
      {
        key: `line-${seq}`,
        description: '',
        unit: 'Item',
        quantity: '1',
        unitPriceNgn: '',
      },
    ]);
  }

  function removeLineItem(key: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((row) => row.key !== key) : prev));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError('Add at least one line item.');
      return;
    }

    for (let i = 0; i < parsedItems.length; i += 1) {
      const row = parsedItems[i];
      if (!row) continue;
      if (row.description.length < 2) {
        setError(`Line ${i + 1}: enter a description (at least 2 characters).`);
        return;
      }
      if (!Number.isFinite(row.quantity) || row.quantity <= 0) {
        setError(`Line ${i + 1}: quantity must be greater than zero.`);
        return;
      }
      if (!Number.isFinite(row.unitPriceNgn) || row.unitPriceNgn < 0) {
        setError(`Line ${i + 1}: unit price cannot be negative.`);
        return;
      }
    }

    if (!Number.isFinite(discountVal) || discountVal < 0) {
      setError('Discount cannot be negative.');
      return;
    }
    if (discountVal > totals.subtotal) {
      setError('Discount cannot exceed the subtotal.');
      return;
    }
    if (!Number.isFinite(vatRateVal) || vatRateVal < 0 || vatRateVal > 50) {
      setError('VAT rate must be between 0% and 50%.');
      return;
    }

    const commonPayload = {
      title,
      clientName,
      clientCompany,
      clientEmail,
      clientPhone,
      clientAddress,
      projectId,
      issueDate,
      discountNgn: discountVal,
      vatRate: vatRateVal,
      notes,
      sellerName,
      sellerTagline,
      sellerRcNumber,
      sellerTaxId,
      sellerAddress,
      sellerPhone,
      sellerEmail,
      sellerWebsite,
      bankName,
      bankAccountName,
      bankAccountNumber,
      bankSortCode,
      signatoryName,
      signatoryTitle,
      items: parsedItems,
    };

    startTransition(async () => {
      if (kind === 'invoice') {
        const res = await saveInvoiceDraftAction({
          ...commonPayload,
          invoiceId: existingInvoice?.id,
          dueDate: secondaryDate,
          paymentTerms: terms,
        });
        if (!res.ok || !res.data) {
          setError(res.error ?? 'Could not save invoice draft.');
          return;
        }
        onSaved({ id: res.data.id, code: res.data.code, kind: 'invoice' });
      } else {
        const res = await saveQuotationDraftAction({
          ...commonPayload,
          quotationId: existingQuotation?.id,
          quotationRequestId:
            existingQuotation?.quotation_request_id ??
            prefillQuote?.quotationRequestId ??
            '',
          validUntil: secondaryDate,
          termsAndConditions: terms,
        });
        if (!res.ok || !res.data) {
          setError(res.error ?? 'Could not save quotation draft.');
          return;
        }
        onSaved({ id: res.data.id, code: res.data.code, kind: 'quotation' });
      }
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-brand-navy/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={
        isEditing
          ? `Edit ${kind === 'invoice' ? 'Invoice' : 'Quotation'} Draft`
          : `New ${kind === 'invoice' ? 'Invoice' : 'Quotation'} Draft`
      }
    >
      <div className="my-4 w-full max-w-4xl rounded-xl border border-border bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-brand-navy">
              {isEditing
                ? `Edit ${kind === 'invoice' ? 'Invoice' : 'Quotation'} Draft`
                : `New ${kind === 'invoice' ? 'Invoice' : 'Quotation'} Draft`}
            </h2>
            <p className="text-xs text-muted-foreground">
              {kind === 'invoice'
                ? 'Saved as Draft first. Only the CEO can formally issue an invoice (which locks all details).'
                : 'Pre-filled from your Billing Defaults. Edit freely while Draft.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-brand-navy"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Core & Dates */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="doc-title" className={LABEL_CLASS}>
                Document Title / Purpose <span className="text-red-600">*</span>
              </label>
              <input
                id="doc-title"
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  kind === 'invoice'
                    ? 'e.g. Arrival Float Bridge — Construction Works'
                    : 'e.g. Proposed Jetty & Float Bridge Works'
                }
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="doc-issue-date" className={LABEL_CLASS}>
                Issue Date (WAT) <span className="text-red-600">*</span>
              </label>
              <input
                id="doc-issue-date"
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="doc-secondary-date" className={LABEL_CLASS}>
                {kind === 'invoice' ? 'Due Date' : 'Valid Until'}
              </label>
              <input
                id="doc-secondary-date"
                type="date"
                value={secondaryDate}
                onChange={(e) => setSecondaryDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Client & Project */}
          <div className="rounded-lg border border-border bg-secondary/20 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wide text-brand-navy">
              Client &amp; Linked Project
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="doc-project" className={LABEL_CLASS}>
                  Link Project (Optional)
                </label>
                <select
                  id="doc-project"
                  value={projectId}
                  onChange={(e) => handleProjectChange(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">— No linked project —</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code ? `${p.code} — ` : ''}
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="doc-client-name" className={LABEL_CLASS}>
                  Client Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="doc-client-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Federal Palace Hotel"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="doc-client-company" className={LABEL_CLASS}>
                  Company / Organization
                </label>
                <input
                  id="doc-client-company"
                  type="text"
                  maxLength={160}
                  value={clientCompany}
                  onChange={(e) => setClientCompany(e.target.value)}
                  placeholder="Optional"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="doc-client-email" className={LABEL_CLASS}>
                  Client Email
                </label>
                <input
                  id="doc-client-email"
                  type="email"
                  maxLength={160}
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="client@example.com"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="doc-client-phone" className={LABEL_CLASS}>
                  Client Phone
                </label>
                <input
                  id="doc-client-phone"
                  type="text"
                  maxLength={80}
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="+234 ..."
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="doc-client-address" className={LABEL_CLASS}>
                  Client Address
                </label>
                <input
                  id="doc-client-address"
                  type="text"
                  maxLength={400}
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="Address / site location"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-brand-navy">
                Line Items ({items.length})
              </p>
              <button
                type="button"
                onClick={addLineItem}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-brand-navy/25 bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add Line
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead className="bg-secondary/50 text-brand-navy">
                  <tr>
                    <th className="px-2.5 py-2 font-semibold">Description</th>
                    <th className="w-24 px-2 py-2 font-semibold">Unit</th>
                    <th className="w-20 px-2 py-2 font-semibold">Qty</th>
                    <th className="w-36 px-2 py-2 font-semibold">Unit Price ({currency})</th>
                    <th className="w-36 px-2 py-2 text-right font-semibold">Line Total</th>
                    <th className="w-10 px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-white">
                  {items.map((line, index) => {
                    const qty = Number(line.quantity);
                    const price = Number(line.unitPriceNgn);
                    const lineTotal =
                      Number.isFinite(qty) &&
                      qty > 0 &&
                      Number.isFinite(price) &&
                      price >= 0
                        ? qty * price
                        : 0;
                    return (
                      <tr key={line.key}>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            required
                            aria-label={`Line ${index + 1} description`}
                            maxLength={300}
                            value={line.description}
                            onChange={(e) =>
                              updateItem(line.key, 'description', e.target.value)
                            }
                            placeholder="Scope / material / service description"
                            className={INPUT_CLASS}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            required
                            aria-label={`Line ${index + 1} unit`}
                            maxLength={40}
                            value={line.unit}
                            onChange={(e) => updateItem(line.key, 'unit', e.target.value)}
                            placeholder="Lot"
                            className={INPUT_CLASS}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            required
                            aria-label={`Line ${index + 1} quantity`}
                            step="any"
                            min="0.001"
                            value={line.quantity}
                            onChange={(e) =>
                              updateItem(line.key, 'quantity', e.target.value)
                            }
                            className={INPUT_CLASS}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            required
                            aria-label={`Line ${index + 1} unit price`}
                            step="0.01"
                            min="0"
                            value={line.unitPriceNgn}
                            onChange={(e) =>
                              updateItem(line.key, 'unitPriceNgn', e.target.value)
                            }
                            placeholder="0.00"
                            className={INPUT_CLASS}
                          />
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-brand-navy tabular-nums">
                          {formatMoney(lineTotal, currency)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeLineItem(line.key)}
                            disabled={items.length === 1}
                            aria-label={`Remove line ${index + 1}`}
                            className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-30"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Discount, VAT & Totals */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="doc-discount" className={LABEL_CLASS}>
                    Discount ({currency})
                  </label>
                  <input
                    id="doc-discount"
                    type="number"
                    step="0.01"
                    min="0"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-vat" className={LABEL_CLASS}>
                    VAT Rate (%)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="doc-vat"
                      type="number"
                      step="0.1"
                      min="0"
                      max="50"
                      value={vatRateInput}
                      onChange={(e) => setVatRateInput(e.target.value)}
                      className={INPUT_CLASS}
                    />
                    <button
                      type="button"
                      onClick={() => setVatRateInput('0')}
                      className="h-9 shrink-0 rounded border border-border bg-secondary/50 px-2 text-xs font-semibold text-brand-navy hover:bg-secondary"
                    >
                      0%
                    </button>
                    <button
                      type="button"
                      onClick={() => setVatRateInput('7.5')}
                      className="h-9 shrink-0 rounded border border-border bg-secondary/50 px-2 text-xs font-semibold text-brand-navy hover:bg-secondary"
                    >
                      7.5%
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-secondary/30 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-semibold text-brand-navy tabular-nums">
                    {formatMoney(totals.subtotal, currency)}
                  </span>
                </div>
                {totals.discount > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Discount</span>
                    <span className="font-semibold text-red-700 tabular-nums">
                      &minus;{formatMoney(totals.discount, currency)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    VAT ({Number(vatRateInput) || 0}%)
                  </span>
                  <span className="font-semibold text-brand-navy tabular-nums">
                    {formatMoney(totals.vat, currency)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-sm">
                  <span className="font-bold text-brand-navy">Grand Total</span>
                  <span className="font-bold text-brand-navy tabular-nums">
                    {formatMoney(totals.total, currency)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Collapsible per-document seller/bank override */}
          <div className="rounded-lg border border-border">
            <button
              type="button"
              onClick={() => setShowHeaderOverride((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-brand-navy hover:bg-secondary/30"
            >
              <span>
                Customize Company Header, Bank Details &amp; Signatory (This Document Only)
              </span>
              {showHeaderOverride ? (
                <ChevronUp className="size-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-4" aria-hidden="true" />
              )}
            </button>

            {showHeaderOverride ? (
              <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label htmlFor="doc-seller-name" className={LABEL_CLASS}>
                    Company Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="doc-seller-name"
                    type="text"
                    required
                    maxLength={160}
                    value={sellerName}
                    onChange={(e) => setSellerName(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-seller-tagline" className={LABEL_CLASS}>
                    Tagline
                  </label>
                  <input
                    id="doc-seller-tagline"
                    type="text"
                    maxLength={200}
                    value={sellerTagline}
                    onChange={(e) => setSellerTagline(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-seller-rc" className={LABEL_CLASS}>
                    RC Number
                  </label>
                  <input
                    id="doc-seller-rc"
                    type="text"
                    maxLength={80}
                    value={sellerRcNumber}
                    onChange={(e) => setSellerRcNumber(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-seller-tin" className={LABEL_CLASS}>
                    TIN
                  </label>
                  <input
                    id="doc-seller-tin"
                    type="text"
                    maxLength={80}
                    value={sellerTaxId}
                    onChange={(e) => setSellerTaxId(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-seller-phone" className={LABEL_CLASS}>
                    Phone
                  </label>
                  <input
                    id="doc-seller-phone"
                    type="text"
                    maxLength={80}
                    value={sellerPhone}
                    onChange={(e) => setSellerPhone(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-seller-email" className={LABEL_CLASS}>
                    Email
                  </label>
                  <input
                    id="doc-seller-email"
                    type="email"
                    maxLength={160}
                    value={sellerEmail}
                    onChange={(e) => setSellerEmail(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="doc-seller-address" className={LABEL_CLASS}>
                    Address
                  </label>
                  <input
                    id="doc-seller-address"
                    type="text"
                    maxLength={400}
                    value={sellerAddress}
                    onChange={(e) => setSellerAddress(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-seller-website" className={LABEL_CLASS}>
                    Website
                  </label>
                  <input
                    id="doc-seller-website"
                    type="text"
                    maxLength={160}
                    value={sellerWebsite}
                    onChange={(e) => setSellerWebsite(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-bank-name" className={LABEL_CLASS}>
                    Bank Name
                  </label>
                  <input
                    id="doc-bank-name"
                    type="text"
                    maxLength={120}
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-bank-acc-name" className={LABEL_CLASS}>
                    Account Name
                  </label>
                  <input
                    id="doc-bank-acc-name"
                    type="text"
                    maxLength={160}
                    value={bankAccountName}
                    onChange={(e) => setBankAccountName(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-bank-acc-no" className={LABEL_CLASS}>
                    Account Number
                  </label>
                  <input
                    id="doc-bank-acc-no"
                    type="text"
                    maxLength={40}
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-bank-sort" className={LABEL_CLASS}>
                    Sort Code
                  </label>
                  <input
                    id="doc-bank-sort"
                    type="text"
                    maxLength={40}
                    value={bankSortCode}
                    onChange={(e) => setBankSortCode(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-sig-name" className={LABEL_CLASS}>
                    Signatory Name
                  </label>
                  <input
                    id="doc-sig-name"
                    type="text"
                    maxLength={120}
                    value={signatoryName}
                    onChange={(e) => setSignatoryName(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="doc-sig-title" className={LABEL_CLASS}>
                    Signatory Title
                  </label>
                  <input
                    id="doc-sig-title"
                    type="text"
                    maxLength={120}
                    value={signatoryTitle}
                    onChange={(e) => setSignatoryTitle(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Terms & Notes */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="doc-terms" className={LABEL_CLASS}>
                {kind === 'invoice' ? 'Payment Terms' : 'Terms & Conditions'}
              </label>
              <textarea
                id="doc-terms"
                maxLength={2000}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className={TEXTAREA_CLASS}
              />
            </div>
            <div>
              <label htmlFor="doc-notes" className={LABEL_CLASS}>
                Notes / Footer
              </label>
              <textarea
                id="doc-notes"
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={TEXTAREA_CLASS}
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="h-9 rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy hover:bg-secondary/50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-60"
            >
              {isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-4" aria-hidden="true" />
              )}
              {isPending
                ? 'Saving...'
                : isEditing
                  ? 'Update Draft'
                  : 'Save Draft'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}