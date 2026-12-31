'use client';

import { useState } from 'react';
import { Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';

export function TestEmailButton() {
  const [sending, setSending] = useState(false);

  async function handleSend() {
    setSending(true);
    try {
      const res = await fetch('/api/notifications/test-email', { method: 'POST' });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; sentTo?: string; redirected?: boolean; error?: string }
        | null;

      if (!res.ok || !data?.ok) {
        toast.error(data?.error || 'Could not send test email.');
        return;
      }

      toast.success(
        data.sentTo
          ? `Test email sent to ${data.sentTo}${data.redirected ? ' (dev override)' : ''}.`
          : 'Test email sent — check your inbox.'
      );
    } catch {
      toast.error('Network error while sending test email.');
    } finally {
      setSending(false);
    }
  }

  return (
    <button
      type="button"
      disabled={sending}
      onClick={handleSend}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
    >
      {sending ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Mail className="size-3.5" />
      )}
      Send Test Email
    </button>
  );
}