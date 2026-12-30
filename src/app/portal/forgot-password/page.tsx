import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/components/shared/brand-mark';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ForgotPasswordForm } from '@/features/auth/components/forgot-password-form';

export const metadata: Metadata = {
  title: 'Forgot Password',
};

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-brand-navy px-4 py-12">
      <Card className="w-full max-w-md border-border shadow-sm">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto">
            <BrandMark tone="dark" />
          </div>
          <CardTitle className="pt-2 text-xl">Reset Portal Password</CardTitle>
          <p className="text-sm text-muted-foreground">
            Enter your work email to receive a password recovery link.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <ForgotPasswordForm />
          <div className="border-t border-border pt-4 text-center">
            <Link
              href="/portal/login"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-brand-navy"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Return to sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}