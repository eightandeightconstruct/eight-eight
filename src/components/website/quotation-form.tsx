'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { COMPANY_SERVICES } from '@/config/company';
import {
  quotationRequestSchema,
  type QuotationRequestValues,
} from '@/lib/validations/public';

export function QuotationForm({ initialService }: { initialService?: string }) {
  const defaultService =
    initialService && COMPANY_SERVICES.some((s) => s.title === initialService)
      ? initialService
      : (COMPANY_SERVICES[0]?.title ?? '');

  const [serverNote, setServerNote] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    fullName: string;
    serviceCategory: string;
    projectLocation: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<QuotationRequestValues>({
    resolver: zodResolver(quotationRequestSchema),
    defaultValues: {
      fullName: '',
      company: '',
      email: '',
      phone: '',
      serviceCategory: defaultService,
      projectLocation: '',
      estimatedBudget: '',
      targetTimeline: '',
      projectScope: '',
    },
  });

  async function onSubmit(values: QuotationRequestValues) {
    setServerNote(null);
    try {
      const response = await fetch('/api/public/quotation-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data: { error?: string } = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          data.error ?? 'Could not submit your quotation request right now. Please try again.';
        setServerNote(message);
        toast.error(message);
        return;
      }
      setSubmitted({
        fullName: values.fullName.trim(),
        serviceCategory: values.serviceCategory,
        projectLocation: values.projectLocation.trim(),
      });
      reset({
        fullName: '',
        company: '',
        email: '',
        phone: '',
        serviceCategory: defaultService,
        projectLocation: '',
        estimatedBudget: '',
        targetTimeline: '',
        projectScope: '',
      });
      toast.success('Quotation request submitted.');
    } catch {
      const message = 'Network error while submitting your request. Please try again.';
      setServerNote(message);
      toast.error(message);
    }
  }

  if (submitted) {
    return (
      <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-700" aria-hidden="true" />
          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-emerald-950">
              Quotation request received, {submitted.fullName}.
            </h3>
            <p className="text-sm leading-relaxed text-emerald-900/85">
              We logged your request for{' '}
              <span className="font-semibold">{submitted.serviceCategory}</span> in{' '}
              <span className="font-semibold">{submitted.projectLocation}</span>. Our team
              will review the scope and contact you regarding next steps or a site visit.
            </p>
          </div>
        </div>
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setSubmitted(null)}
            className="inline-flex h-10 items-center rounded-lg border border-emerald-300 bg-white px-4 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
          >
            Submit another quotation request
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-7" noValidate>
      {/* 01 Contact Details */}
      <fieldset className="space-y-4">
        <legend className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-gold">
          01 &middot; Contact Details
        </legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quote-fullName">Full name *</Label>
            <Input
              id="quote-fullName"
              autoComplete="name"
              className="h-11 md:h-10"
              {...register('fullName')}
              placeholder="Contact person name"
            />
            {errors.fullName ? (
              <p className="text-xs text-destructive">{errors.fullName.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quote-company">Company / Organization</Label>
            <Input
              id="quote-company"
              autoComplete="organization"
              className="h-11 md:h-10"
              {...register('company')}
              placeholder="Optional organization name"
            />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quote-email">Email address *</Label>
            <Input
              id="quote-email"
              type="email"
              autoComplete="email"
              className="h-11 md:h-10"
              {...register('email')}
              placeholder="you@company.com"
            />
            {errors.email ? (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quote-phone">Phone number *</Label>
            <Input
              id="quote-phone"
              type="tel"
              autoComplete="tel"
              className="h-11 md:h-10"
              {...register('phone')}
              placeholder="Reachable phone number"
            />
            {errors.phone ? (
              <p className="text-xs text-destructive">{errors.phone.message}</p>
            ) : null}
          </div>
        </div>
      </fieldset>

      {/* 02 Project Information */}
      <fieldset className="space-y-4 border-t border-border pt-6">
        <legend className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-gold">
          02 &middot; Project Information
        </legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quote-serviceCategory">Service category *</Label>
            <select
              id="quote-serviceCategory"
              {...register('serviceCategory')}
              className="flex h-11 w-full rounded-lg border border-input bg-white px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 md:h-10 md:text-sm"
            >
              {COMPANY_SERVICES.map((service) => (
                <option key={service.slug} value={service.title}>
                  {service.title}
                </option>
              ))}
            </select>
            {errors.serviceCategory ? (
              <p className="text-xs text-destructive">{errors.serviceCategory.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quote-projectLocation">Project location *</Label>
            <Input
              id="quote-projectLocation"
              className="h-11 md:h-10"
              {...register('projectLocation')}
              placeholder="City, state, or site area"
            />
            {errors.projectLocation ? (
              <p className="text-xs text-destructive">{errors.projectLocation.message}</p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quote-estimatedBudget">Estimated budget range</Label>
            <Input
              id="quote-estimatedBudget"
              className="h-11 md:h-10"
              {...register('estimatedBudget')}
              placeholder="Optional — leave blank if open"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="quote-targetTimeline">Target start / timeline</Label>
            <Input
              id="quote-targetTimeline"
              className="h-11 md:h-10"
              {...register('targetTimeline')}
              placeholder="e.g. Q1 2027 or flexible"
            />
          </div>
        </div>
      </fieldset>

      {/* 03 Scope & Requirements */}
      <fieldset className="space-y-4 border-t border-border pt-6">
        <legend className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-gold">
          03 &middot; Scope &amp; Requirements
        </legend>
        <div className="space-y-1.5">
          <Label htmlFor="quote-projectScope">Project scope &amp; requirements *</Label>
          <Textarea
            id="quote-projectScope"
            className="min-h-32"
            {...register('projectScope')}
            placeholder="Describe the building or site type, approximate size, whether drawings are available, and any key goals or constraints."
          />
          {errors.projectScope ? (
            <p className="text-xs text-destructive">{errors.projectScope.message}</p>
          ) : null}
        </div>
      </fieldset>

      {serverNote ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {serverNote}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-12 w-full gap-2 rounded-lg px-6 text-sm font-semibold sm:w-auto"
        >
          <FileText className="size-4" aria-hidden="true" />
          {isSubmitting ? 'Submitting request...' : 'Submit Quotation Request'}
        </Button>
        <p className="text-xs text-slate-500">
          Drawings not finalized yet? Share your best summary — we will guide the next step.
        </p>
      </div>
    </form>
  );
}