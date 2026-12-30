'use client';

import { useTransition } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { signOutAction } from '@/features/auth/actions';

export function SignOutButton({ variant = 'outline' }: { variant?: 'outline' | 'default' }) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant={variant}
      disabled={pending}
      className="h-9 gap-1.5"
      onClick={() => startTransition(() => void signOutAction())}
    >
      <LogOut className="size-4" aria-hidden="true" />
      {pending ? 'Signing out...' : 'Sign out'}
    </Button>
  );
}