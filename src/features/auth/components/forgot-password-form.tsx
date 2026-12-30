'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { requestPasswordResetAction } from '@/features/auth/actions';
import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from '@/lib/validations/auth';

export function ForgotPasswordForm() {
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  async function onSubmit(values: ForgotPasswordValues) {
    setFeedback(null);
    const result = await requestPasswordResetAction(values);
    if (result.error) {
      setFeedback({ type: 'error', text: result.error });
    } else if (result.message) {
      setFeedback({ type: 'success', text: result.message });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="forgot-email">Registered work email</Label>
        <Input
          id="forgot-email"
          type="email"
          autoComplete="email"
          placeholder="name@eightandeight.com"
          {...register('email')}
        />
        {errors.email ? (
          <p className="text-xs text-destructive">{errors.email.message}</p>
        ) : null}
      </div>

      {feedback ? (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={
            feedback.type === 'error'
              ? 'rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800'
              : 'rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800'
          }
        >
          {feedback.text}
        </div>
      ) : null}

      <Button type="submit" disabled={isSubmitting} className="h-10 w-full">
        {isSubmitting ? 'Sending link...' : 'Send Reset Link'}
      </Button>
    </form>
  );
}