import type { Metadata } from 'next';
import { BrandMark } from '@/components/shared/brand-mark';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';

export const metadata: Metadata = {
  title: 'Set New Password',
};

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-brand-navy px-4 py-12">
      <Card className="w-full max-w-md border-border shadow-sm">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto">
            <BrandMark tone="dark" />
          </div>
          <CardTitle className="pt-2 text-xl">Create New Password</CardTitle>
          <p className="text-sm text-muted-foreground">
            Choose a strong password for your Eight&amp;Eight portal account.
          </p>
        </CardHeader>
        <CardContent>
          <ResetPasswordForm />
        </CardContent>
      </Card>
    </main>
  );
}