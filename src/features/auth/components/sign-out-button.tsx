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
      onClick={() =>
        startTransition(async () => {
          try {
            if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
              const reg = await navigator.serviceWorker.getRegistration('/sw.js');
              const sub = await reg?.pushManager.getSubscription();
              if (sub) {
                await fetch('/api/push/subscribe', {
                  method: 'DELETE',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ endpoint: sub.endpoint }),
                }).catch(() => undefined);
                await sub.unsubscribe().catch(() => undefined);
              }
            }
          } catch {
            // ignore push cleanup errors so sign-out always completes
          }
          await signOutAction();
        })
      }
    >
      <LogOut className="size-4" aria-hidden="true" />
      {pending ? 'Signing out...' : 'Sign out'}
    </Button>
  );
}