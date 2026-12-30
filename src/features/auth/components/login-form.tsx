'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signInAction } from '@/features/auth/actions';
import { loginSchema, type LoginValues } from '@/lib/validations/auth';

export function LoginForm({
  nextPath,
  disabled = false,
}: {
  nextPath?: string | null;
  disabled?: boolean;
}) {
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    const result = await signInAction(values, nextPath);
    if (result?.error) {
      setServerError(result.error);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="login-email">Work email</Label>
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          disabled={disabled || isSubmitting}
          placeholder="name@eightandeight.com"
          {...register('email')}
        />
        {errors.email ? (
          <p className="text-xs text-destructive">{errors.email.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="login-password">Password</Label>
          <Link
            href="/portal/forgot-password"
            className="text-xs font-medium text-brand-navy hover:text-brand-gold"
          >
            Forgot password?
          </Link>
        </div>
        <Input
          id="login-password"
          type="password"
          autoComplete="current-password"
          disabled={disabled || isSubmitting}
          placeholder="Enter your password"
          {...register('password')}
        />
        {errors.password ? (
          <p className="text-xs text-destructive">{errors.password.message}</p>
        ) : null}
      </div>

      {serverError ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {serverError}
        </div>
      ) : null}

      <Button
        type="submit"
        disabled={disabled || isSubmitting}
        className="h-10 w-full gap-2"
      >
        <Lock className="size-4" aria-hidden="true" />
        {isSubmitting ? 'Signing in...' : 'Sign In to Portal'}
      </Button>
    </form>
  );
}