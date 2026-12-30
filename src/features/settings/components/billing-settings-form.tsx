'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  FileText,
  Landmark,
  Loader2,
  Save,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { updateCompanyBillingSettingsAction } from '@/features/documents/actions';
import type { CompanyBillingSettingsRow } from '@/types/documents';

interface BillingSettingsFormProps {
  initialSettings: CompanyBillingSettingsRow | null;
  ceoFullName: string;
}

const INPUT_CLASS =
  'h-10 w-full rounded-md border border-border bg-white px-3 text-sm text-brand-navy placeholder:text-muted-foreground/70 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/15';

const TEXTAREA_CLASS =
  'min-h-[88px] w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-brand-navy placeholder:text-muted-foreground/70 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/15';

const LABEL_CLASS = 'block text-xs font-semibold text-brand-navy mb-1.5';

function formatWatTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Lagos',
  }).format(date);
}

export function BillingSettingsForm({
  initialSettings,
  ceoFullName,
}: BillingSettingsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [companyName, setCompanyName] = useState(
    initialSettings?.company_name ?? 'Eight & Eight'
  );
  const [tagline, setTagline] = useState(initialSettings?.tagline ?? '');
  const [rcNumber, setRcNumber] = useState(initialSettings?.rc_number ?? '');
  const [taxId, setTaxId] = useState(initialSettings?.tax_id ?? '');
  const [address, setAddress] = useState(initialSettings?.address ?? '');
  const [phone, setPhone] = useState(initialSettings?.phone ?? '');
  const [email, setEmail] = useState(initialSettings?.email ?? '');
  const [website, setWebsite] = useState(initialSettings?.website ?? '');

  const [bankName, setBankName] = useState(initialSettings?.bank_name ?? '');
  const [accountName, setAccountName] = useState(
    initialSettings?.account_name ?? ''
  );
  const [accountNumber, setAccountNumber] = useState(
    initialSettings?.account_number ?? ''
  );
  const [sortCode, setSortCode] = useState(initialSettings?.sort_code ?? '');

  const [defaultCurrency, setDefaultCurrency] = useState(
    initialSettings?.default_currency ?? 'NGN'
  );
  const [defaultVatRate, setDefaultVatRate] = useState(
    String(Number(initialSettings?.default_vat_rate ?? 0))
  );
  const [defaultPaymentTerms, setDefaultPaymentTerms] = useState(
    initialSettings?.default_payment_terms ??
      'Payment due as agreed. Please quote invoice number on transfer narration.'
  );
  const [defaultFooterNote, setDefaultFooterNote] = useState(
    initialSettings?.default_footer_note ?? 'Thank you for your business.'
  );
  const [defaultSignatoryName, setDefaultSignatoryName] = useState(
    initialSettings?.default_signatory_name ?? ''
  );
  const [defaultSignatoryTitle, setDefaultSignatoryTitle] = useState(
    initialSettings?.default_signatory_title ?? 'Chief Executive Officer'
  );

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(
    initialSettings?.updated_at ?? null
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const parsedVat = Number(defaultVatRate);
    if (!Number.isFinite(parsedVat) || parsedVat < 0 || parsedVat > 50) {
      setError('Default VAT rate must be a number between 0 and 50.');
      return;
    }

    startTransition(async () => {
      const result = await updateCompanyBillingSettingsAction({
        companyName,
        tagline,
        rcNumber,
        taxId,
        address,
        phone,
        email,
        website,
        bankName,
        accountName,
        accountNumber,
        sortCode,
        defaultCurrency: defaultCurrency.trim().toUpperCase() || 'NGN',
        defaultVatRate: parsedVat,
        defaultPaymentTerms,
        defaultFooterNote,
        defaultSignatoryName,
        defaultSignatoryTitle,
      });

      if (!result.ok) {
        setError(result.error ?? 'Could not save billing defaults.');
        return;
      }

      if (result.data) {
        setLastUpdated(result.data.updated_at);
        setDefaultCurrency(result.data.default_currency);
        setDefaultVatRate(String(Number(result.data.default_vat_rate)));
      }

      setSuccess(
        'Company billing defaults saved. New quotes, invoices, and receipts will pre-fill with these details (still editable per draft).'
      );
      router.refresh();
    });
  }

  const formattedUpdated = formatWatTimestamp(lastUpdated);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {success ? (
        <div
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </div>
      ) : null}

      {/* Company Header & Identity */}
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="size-4 text-brand-navy" aria-hidden="true" />
            Company Header &amp; Registration
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="billing-company-name" className={LABEL_CLASS}>
              Company Name <span className="text-red-600">*</span>
            </label>
            <input
              id="billing-company-name"
              type="text"
              required
              maxLength={160}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Eight & Eight"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="billing-tagline" className={LABEL_CLASS}>
              Tagline / Subtitle
            </label>
            <input
              id="billing-tagline"
              type="text"
              maxLength={200}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Engineering, Construction & Marine Services"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="billing-rc" className={LABEL_CLASS}>
              RC Number
            </label>
            <input
              id="billing-rc"
              type="text"
              maxLength={80}
              value={rcNumber}
              onChange={(e) => setRcNumber(e.target.value)}
              placeholder="RC 1234567"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="billing-tin" className={LABEL_CLASS}>
              Tax Identification Number (TIN)
            </label>
            <input
              id="billing-tin"
              type="text"
              maxLength={80}
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              placeholder="00000000-0001"
              className={INPUT_CLASS}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="billing-address" className={LABEL_CLASS}>
              Registered Business Address
            </label>
            <textarea
              id="billing-address"
              maxLength={400}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street address, area, Lagos, Nigeria"
              className={TEXTAREA_CLASS}
            />
          </div>
          <div>
            <label htmlFor="billing-phone" className={LABEL_CLASS}>
              Billing Phone
            </label>
            <input
              id="billing-phone"
              type="text"
              maxLength={80}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+234 ..."
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="billing-email" className={LABEL_CLASS}>
              Billing Email
            </label>
            <input
              id="billing-email"
              type="email"
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="accounts@company.com"
              className={INPUT_CLASS}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="billing-website" className={LABEL_CLASS}>
              Website
            </label>
            <input
              id="billing-website"
              type="text"
              maxLength={160}
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://eightandeight.com"
              className={INPUT_CLASS}
            />
          </div>
        </CardContent>
      </Card>

      {/* Bank Account Details */}
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Landmark className="size-4 text-brand-navy" aria-hidden="true" />
            Default Bank Account Details
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="billing-bank-name" className={LABEL_CLASS}>
              Bank Name
            </label>
            <input
              id="billing-bank-name"
              type="text"
              maxLength={120}
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="e.g. Zenith Bank / GTBank / Access Bank"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="billing-account-name" className={LABEL_CLASS}>
              Account Name
            </label>
            <input
              id="billing-account-name"
              type="text"
              maxLength={160}
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Eight & Eight Limited"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="billing-account-number" className={LABEL_CLASS}>
              Account Number
            </label>
            <input
              id="billing-account-number"
              type="text"
              maxLength={40}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="0000000000"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="billing-sort-code" className={LABEL_CLASS}>
              Sort Code / Branch Code (Optional)
            </label>
            <input
              id="billing-sort-code"
              type="text"
              maxLength={40}
              value={sortCode}
              onChange={(e) => setSortCode(e.target.value)}
              placeholder="Optional"
              className={INPUT_CLASS}
            />
          </div>
        </CardContent>
      </Card>

      {/* Tax, Terms & Signatory */}
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="size-4 text-brand-navy" aria-hidden="true" />
            Tax, Terms &amp; Signatory Defaults
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="billing-currency" className={LABEL_CLASS}>
                Default Currency
              </label>
              <input
                id="billing-currency"
                type="text"
                required
                maxLength={8}
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())}
                placeholder="NGN"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="billing-vat" className={LABEL_CLASS}>
                Default VAT Rate (%)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="billing-vat"
                  type="number"
                  step="0.1"
                  min={0}
                  max={50}
                  value={defaultVatRate}
                  onChange={(e) => setDefaultVatRate(e.target.value)}
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => setDefaultVatRate('0')}
                  className="h-10 shrink-0 rounded-md border border-border bg-secondary/50 px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary"
                >
                  0%
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultVatRate('7.5')}
                  className="h-10 shrink-0 rounded-md border border-border bg-secondary/50 px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary"
                >
                  7.5%
                </button>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Can still be overridden per quote or invoice draft.
              </p>
            </div>
            <div>
              <label htmlFor="billing-signatory-name" className={LABEL_CLASS}>
                Default Signatory Name
              </label>
              <input
                id="billing-signatory-name"
                type="text"
                maxLength={120}
                value={defaultSignatoryName}
                onChange={(e) => setDefaultSignatoryName(e.target.value)}
                placeholder={ceoFullName}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="billing-signatory-title" className={LABEL_CLASS}>
                Default Signatory Title
              </label>
              <input
                id="billing-signatory-title"
                type="text"
                maxLength={120}
                value={defaultSignatoryTitle}
                onChange={(e) => setDefaultSignatoryTitle(e.target.value)}
                placeholder="Chief Executive Officer"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="billing-terms" className={LABEL_CLASS}>
              Default Payment Terms
            </label>
            <textarea
              id="billing-terms"
              maxLength={1200}
              value={defaultPaymentTerms}
              onChange={(e) => setDefaultPaymentTerms(e.target.value)}
              className={TEXTAREA_CLASS}
            />
          </div>

          <div>
            <label htmlFor="billing-footer" className={LABEL_CLASS}>
              Default Footer Note
            </label>
            <textarea
              id="billing-footer"
              maxLength={600}
              value={defaultFooterNote}
              onChange={(e) => setDefaultFooterNote(e.target.value)}
              className={TEXTAREA_CLASS}
            />
          </div>
        </CardContent>
      </Card>

      {/* Live Preview */}
      <Card className="border-brand-gold/40 bg-brand-gold-soft/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Eye className="size-4 text-brand-navy" aria-hidden="true" />
            Live Letterhead &amp; Bank Preview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-border bg-white p-5 text-sm shadow-xs">
            <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row">
              <div>
                <p className="text-lg font-bold text-brand-navy">
                  {companyName || 'Company Name'}
                </p>
                {tagline ? (
                  <p className="text-xs text-muted-foreground">{tagline}</p>
                ) : null}
                <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                  {address ? <p>{address}</p> : null}
                  {phone || email || website ? (
                    <p>
                      {[phone, email, website].filter(Boolean).join(' • ')}
                    </p>
                  ) : null}
                  {rcNumber || taxId ? (
                    <p className="font-medium text-brand-navy">
                      {[
                        rcNumber ? `RC: ${rcNumber}` : null,
                        taxId ? `TIN: ${taxId}` : null,
                      ]
                        .filter(Boolean)
                        .join(' | ')}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-gold">
                  INVOICE / QUOTE DEFAULT
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Currency:{' '}
                  <span className="font-semibold text-brand-navy">
                    {defaultCurrency || 'NGN'}
                  </span>{' '}
                  • VAT:{' '}
                  <span className="font-semibold text-brand-navy">
                    {defaultVatRate || '0'}%
                  </span>
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 text-xs sm:grid-cols-2">
              <div className="rounded-md bg-secondary/40 p-3">
                <p className="font-semibold text-brand-navy">Bank Details</p>
                {bankName || accountName || accountNumber ? (
                  <div className="mt-1 space-y-0.5 text-muted-foreground">
                    {bankName ? <p>Bank: {bankName}</p> : null}
                    {accountName ? <p>Account Name: {accountName}</p> : null}
                    {accountNumber ? (
                      <p className="font-semibold text-brand-navy">
                        Account No: {accountNumber}
                      </p>
                    ) : null}
                    {sortCode ? <p>Sort Code: {sortCode}</p> : null}
                  </div>
                ) : (
                  <p className="mt-1 italic text-muted-foreground">
                    No default bank details entered yet.
                  </p>
                )}
              </div>
              <div className="rounded-md bg-secondary/40 p-3">
                <p className="font-semibold text-brand-navy">Authorised Signatory</p>
                <p className="mt-2 font-semibold text-brand-navy">
                  {defaultSignatoryName || ceoFullName}
                </p>
                <p className="text-muted-foreground">
                  {defaultSignatoryTitle || 'Chief Executive Officer'}
                </p>
              </div>
            </div>

            {defaultPaymentTerms || defaultFooterNote ? (
              <div className="mt-4 border-t border-border pt-3 text-[11px] text-muted-foreground">
                {defaultPaymentTerms ? <p>{defaultPaymentTerms}</p> : null}
                {defaultFooterNote ? (
                  <p className="mt-1 italic">{defaultFooterNote}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Action Footer */}
      <div className="flex flex-col-reverse items-start justify-between gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
        <p className="text-xs text-muted-foreground">
          {formattedUpdated
            ? `Last saved ${formattedUpdated} (WAT)`
            : 'Using initial defaults — save once to persist your company billing profile.'}
        </p>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-60"
        >
          {isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {isPending ? 'Saving...' : 'Save Billing Defaults'}
        </button>
      </div>
    </form>
  );
}