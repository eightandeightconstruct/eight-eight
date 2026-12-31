'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  contactInquirySchema,
  type ContactInquiryValues,
} from '@/lib/validations/public';

export function ContactForm() {
  const [serverNote, setServerNote] = useState<string | null>(null);
  const [submittedName, setSubmittedName] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactInquiryValues>({
    resolver: zodResolver(contactInquirySchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      subject: '',
      message: '',
    },
  });

  async function onSubmit(values: ContactInquiryValues) {
    setServerNote(null);
    try {
      const response = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data: { error?: string } = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = data.error ?? 'Could not send your inquiry right now. Please try again.';
        setServerNote(message);
        toast.error(message);
        return;
      }
      setSubmittedName(values.fullName.trim());
      reset();
      toast.success('Inquiry received — our team will respond shortly.');
    } catch {
      const message = 'Network error while sending your inquiry. Please try again.';
      setServerNote(message);
      toast.error(message);
    }
  }

  if (submittedName) {
    return (
      <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-700" aria-hidden="true" />
          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-emerald-950">
              Thank you, {submittedName}. Your inquiry is in.
            </h3>
            <p className="text-sm leading-relaxed text-emerald-900/85">
              Our operations team has received your message and will follow up using the
              contact details you provided.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/request-quotation"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-navy px-4 text-xs font-semibold text-white hover:bg-brand-navy-light"
          >
            Need a formal quote?
            <ArrowRight className="size-3.5 text-brand-gold" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => setSubmittedName(null)}
            className="inline-flex h-10 items-center rounded-lg border border-emerald-300 bg-white px-4 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
          >
            Send another message
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-fullName">Full name *</Label>
          <Input
            id="contact-fullName"
            autoComplete="name"
            className="h-11 md:h-10"
            {...register('fullName')}
            placeholder="Your full name"
          />
          {errors.fullName ? (
            <p className="text-xs text-destructive">{errors.fullName.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contact-email">Email address *</Label>
          <Input
            id="contact-email"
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
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-phone">Phone number</Label>
          <Input
            id="contact-phone"
            type="tel"
            autoComplete="tel"
            className="h-11 md:h-10"
            {...register('phone')}
            placeholder="Optional reachable number"
          />
          {errors.phone ? (
            <p className="text-xs text-destructive">{errors.phone.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contact-subject">Subject *</Label>
          <Input
            id="contact-subject"
            className="h-11 md:h-10"
            {...register('subject')}
            placeholder="How can we help?"
          />
          {errors.subject ? (
            <p className="text-xs text-destructive">{errors.subject.message}</p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="contact-message">Message *</Label>
        <Textarea
          id="contact-message"
          className="min-h-32"
          {...register('message')}
          placeholder="Tell us about your project, site location, or inquiry."
        />
        {errors.message ? (
          <p className="text-xs text-destructive">{errors.message.message}</p>
        ) : null}
      </div>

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
          <Send className="size-4" aria-hidden="true" />
          {isSubmitting ? 'Sending inquiry...' : 'Send Inquiry'}
        </Button>
        <p className="text-xs text-slate-500">
          Your details are reviewed directly by the Eight&amp;Eight team.
        </p>
      </div>
    </form>
  );
}