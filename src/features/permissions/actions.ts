'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import { togglePermissionSchema } from '@/lib/validations/auth';

export interface TogglePermissionResult {
  ok: boolean;
  error?: string;
  granted?: boolean;
  previousValue?: boolean;
}

export async function toggleAdminPermissionAction(
  input: unknown
): Promise<TogglePermissionResult> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'Unauthorized action.' };
  }

  const parsed = togglePermissionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid permission request.',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('set_admin_permission', {
    p_target_user_id: parsed.data.targetUserId,
    p_permission_key: parsed.data.permissionKey,
    p_granted: parsed.data.granted,
    p_reason: parsed.data.reason ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const payload = data as {
    previous_value?: boolean;
    new_value?: boolean;
  } | null;

  revalidatePath('/portal/settings/permissions');
  revalidatePath('/portal/dashboard');

  return {
    ok: true,
    granted: payload?.new_value ?? parsed.data.granted,
    previousValue: payload?.previous_value,
  };
}