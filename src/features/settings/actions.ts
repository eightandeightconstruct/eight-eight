'use server';

import { revalidatePath } from 'next/cache';
import { getSessionContext } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import { updateOwnProfileSchema } from '@/lib/validations/profile';

export interface ProfileActionResult {
  ok: boolean;
  error?: string;
}

export async function updateOwnProfileAction(
  rawInput: unknown
): Promise<ProfileActionResult> {
  const ctx = await getSessionContext();

  if (
    ctx.status === 'unconfigured' ||
    ctx.status === 'unauthenticated' ||
    ctx.status === 'missing_profile' ||
    ctx.status === 'suspended'
  ) {
    return {
      ok: false,
      error:
        'You must be signed in with an active staff profile to update your details.',
    };
  }

  const parsed = updateOwnProfileSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid profile details.',
    };
  }

  const phoneValue =
    parsed.data.phone && parsed.data.phone.length > 0
      ? parsed.data.phone
      : null;

  const supabase = await createClient();
  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: parsed.data.fullName,
      phone: phoneValue,
    })
    .eq('id', ctx.profile.id);

  if (error) {
    return {
      ok: false,
      error: `Could not update profile (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidatePath('/portal/settings');
  revalidatePath('/portal/settings/permissions');
  revalidatePath('/portal/dashboard');
  revalidatePath('/portal/audit-logs');

  return { ok: true };
}