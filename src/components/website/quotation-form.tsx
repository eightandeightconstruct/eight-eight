'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FileText } from 'lucide-react';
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

export function QuotationForm() {
  const [serverNote, setServerNote] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<QuotationRequestValues>({
    resolver: zodResolver(quotationRequestSchema),
    defaultValues: {
      fullName: '',
      company: '',
      email: '',
      phone: '',
      serviceCategory: COMPANY_SERVICES[0]?.title ?? '',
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
        const message = data.error ?? 'Could not submit quotation request right now.';
        setServerNote(message);
        toast.info(message);
        return;
      }
      toast.success('Quotation request submitted.');
    } catch {
      const message = 'Network error while validating request. Please try again.';
      setServerNote(message);
      toast.error(message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="quote-fullName">Full name *</Label>
          <Input id="quote-fullName" {...register('fullName')} placeholder="Contact person name" />
          {errors.fullName ? (
            <p className="text-xs text-destructive">{errors.fullName.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quote-company">Company / Organization</Label>
          <Input id="quote-company" {...register('company')} placeholder="Optional organization name" />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="quote-email">Email address *</Label>
          <Input id="quote-email" type="email" {...register('email')} placeholder="you@company.com" />
          {errors.email ? (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quote-phone">Phone number *</Label>
          <Input id="quote-phone" {...register('phone')} placeholder="Reachable phone number" />
          {errors.phone ? (
            <p className="text-xs text-destructive">{errors.phone.message}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="quote-serviceCategory">Service category *</Label>
          <select
            id="quote-serviceCategory"
            {...register('serviceCategory')}
            className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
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
            {...register('estimatedBudget')}
            placeholder="Optional — leave blank if open"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quote-targetTimeline">Target start / timeline</Label>
          <Input
            id="quote-targetTimeline"
            {...register('targetTimeline')}
            placeholder="e.g. Q2 2027"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="quote-projectScope">Project scope & requirements *</Label>
        <Textarea
          id="quote-projectScope"
          {...register('projectScope')}
          placeholder="Outline the structure type, approximate scale, drawings available, and key deliverables."
        />
        {errors.projectScope ? (
          <p className="text-xs text-destructive">{errors.projectScope.message}</p>
        ) : null}
      </div>

      {serverNote ? (
        <div
          role="status"
          className="rounded-md border border-brand-gold/50 bg-brand-gold-soft px-4 py-3 text-sm text-brand-navy"
        >
          {serverNote}
        </div>
      ) : null}

      <Button type="submit" disabled={isSubmitting} className="h-10 gap-2 px-6">
        <FileText className="size-4" aria-hidden="true" />
        {isSubmitting ? 'Validating...' : 'Submit Quotation Request'}
      </Button>
    </form>
  );
}