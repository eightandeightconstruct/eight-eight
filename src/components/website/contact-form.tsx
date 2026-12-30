'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Send } from 'lucide-react';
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

  const {
    register,
    handleSubmit,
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
        const message = data.error ?? 'Could not submit inquiry right now.';
        setServerNote(message);
        toast.info(message);
        return;
      }
      toast.success('Inquiry submitted.');
    } catch {
      const message = 'Network error while validating inquiry. Please try again.';
      setServerNote(message);
      toast.error(message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-fullName">Full name *</Label>
          <Input id="contact-fullName" {...register('fullName')} placeholder="Your full name" />
          {errors.fullName ? (
            <p className="text-xs text-destructive">{errors.fullName.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contact-email">Email address *</Label>
          <Input id="contact-email" type="email" {...register('email')} placeholder="you@company.com" />
          {errors.email ? (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-phone">Phone number</Label>
          <Input id="contact-phone" {...register('phone')} placeholder="Optional contact number" />
          {errors.phone ? (
            <p className="text-xs text-destructive">{errors.phone.message}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contact-subject">Subject *</Label>
          <Input id="contact-subject" {...register('subject')} placeholder="How can we help?" />
          {errors.subject ? (
            <p className="text-xs text-destructive">{errors.subject.message}</p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="contact-message">Message *</Label>
        <Textarea
          id="contact-message"
          {...register('message')}
          placeholder="Tell us about your project, location, or inquiry."
        />
        {errors.message ? (
          <p className="text-xs text-destructive">{errors.message.message}</p>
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
        <Send className="size-4" aria-hidden="true" />
        {isSubmitting ? 'Validating...' : 'Send Inquiry'}
      </Button>
    </form>
  );
}