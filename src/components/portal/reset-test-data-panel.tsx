'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const REQUIRED_PHRASE = 'DELETE TEST DATA';

interface ResetResult {
  ok: boolean;
  cleared: string[];
  skipped: string[];
  staffRemoved: number;
  filesRemoved: number;
  errors: { target: string; message: string }[];
}

export function ResetTestDataPanel() {
  const [confirmation, setConfirmation] = useState('');
  const [deleteStaff, setDeleteStaff] = useState(false);
  const [deletePortalMedia, setDeletePortalMedia] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [result, setResult] = useState<ResetResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isUnlocked = confirmation.trim() === REQUIRED_PHRASE;

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    if (!isUnlocked || isDeleting) return;

    setErrorMsg(null);
    setResult(null);
    setIsDeleting(true);

    try {
      const response = await fetch('/api/admin/reset-test-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmation: confirmation.trim(),
          deleteStaff,
          deletePortalMedia,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const msg = data.error ?? 'Failed to clear test data.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      setResult(data as ResetResult);
      setConfirmation('');
      setDeleteStaff(false);
      setDeletePortalMedia(false);
      if (data.ok) {
        toast.success('Clean slate complete.');
      } else {
        toast.warning('Cleanup finished with some warnings.');
      }
    } catch {
      const msg = 'Network error while running cleanup. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6 rounded-2xl border border-red-200 bg-white p-6 shadow-xs sm:p-8">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700">
          <AlertTriangle className="size-5" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-red-950">
            Clean All Test / Demo Data
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Wipes all operational portal records (projects, site reports, quotations,
            invoices, payments, inventory, clients, inquiries, and notifications) for a
            fresh go-live start.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>
          <strong>Always protected:</strong> Your CEO login account, role configuration,
          and all public website media (hero banner, icons, and branding).
        </span>
      </div>

      <form onSubmit={handleReset} className="space-y-5 border-t border-red-100 pt-5">
        <div className="space-y-3">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5 hover:bg-secondary/40">
            <input
              type="checkbox"
              checked={deleteStaff}
              onChange={(e) => setDeleteStaff(e.target.checked)}
              className="mt-1 size-4 accent-red-600"
            />
            <span className="text-sm">
              <span className="block font-semibold text-brand-navy">
                Also delete non-CEO test staff accounts
              </span>
              <span className="block text-xs text-slate-500">
                Removes all Admin &amp; Site Supervisor accounts from Profiles &amp; Auth.
                Your CEO account stays untouched.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5 hover:bg-secondary/40">
            <input
              type="checkbox"
              checked={deletePortalMedia}
              onChange={(e) => setDeletePortalMedia(e.target.checked)}
              className="mt-1 size-4 accent-red-600"
            />
            <span className="text-sm">
              <span className="block font-semibold text-brand-navy">
                Also delete portal uploads (site photos &amp; documents)
              </span>
              <span className="block text-xs text-slate-500">
                Empties internal storage buckets only. Leave unchecked to protect all media.
              </span>
            </span>
          </label>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirm-reset-phrase" className="text-sm font-medium text-slate-800">
            Type <span className="font-mono font-bold text-red-700">{REQUIRED_PHRASE}</span>{' '}
            to unlock:
          </Label>
          <Input
            id="confirm-reset-phrase"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder={REQUIRED_PHRASE}
            autoComplete="off"
            className="h-11 max-w-md font-mono"
          />
        </div>

        <Button
          type="submit"
          variant="destructive"
          disabled={!isUnlocked || isDeleting}
          className="h-11 gap-2 px-5 font-semibold"
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {isDeleting ? 'Cleaning test data...' : 'Delete All Test Data'}
        </Button>
      </form>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {errorMsg}
        </div>
      ) : null}

      {result ? (
        <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-950">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="size-4 text-emerald-700" aria-hidden="true" />
            <span>
              Cleared {result.cleared.length} table(s)/bucket(s)
              {result.staffRemoved > 0 ? ` · Removed ${result.staffRemoved} staff account(s)` : ''}
              {result.filesRemoved > 0 ? ` · Deleted ${result.filesRemoved} portal file(s)` : ''}
            </span>
          </div>
          {result.errors.length > 0 ? (
            <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <p className="font-semibold">Some targets could not be cleared:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {result.errors.map((err) => (
                  <li key={err.target}>
                    <span className="font-mono font-semibold">{err.target}:</span>{' '}
                    {err.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}