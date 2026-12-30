'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { updateOwnProfileAction } from '@/features/settings/actions';

export function ProfileSettingsForm({
  initialFullName,
  initialPhone,
}: {
  initialFullName: string;
  initialPhone: string;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName);
  const [phone, setPhone] = useState(initialPhone);
  const [saving, setSaving] = useState(false);

  const normalizedPhone = phone.trim();
  const hasChanges =
    fullName.trim() !== initialFullName.trim() ||
    normalizedPhone !== initialPhone.trim();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fullName.trim()) {
      toast.error('Please enter your full name.');
      return;
    }

    setSaving(true);
    const result = await updateOwnProfileAction({
      fullName,
      phone: normalizedPhone,
    });
    setSaving(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not save your profile.');
      return;
    }

    toast.success('Profile updated.');
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="profile-full-name"
            className="text-xs font-medium text-muted-foreground"
          >
            Full Name
          </label>
          <input
            id="profile-full-name"
            name="fullName"
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Enter your real full name"
            className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy focus:border-brand-navy focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-phone"
            className="text-xs font-medium text-muted-foreground"
          >
            Phone Number (optional)
          </label>
          <input
            id="profile-phone"
            name="phone"
            type="tel"
            maxLength={40}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Optional"
            className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy focus:border-brand-navy focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center justify-end">
        <button
          type="submit"
          disabled={saving || !hasChanges}
          className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-navy-light disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}