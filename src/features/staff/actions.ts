'use server';
import { getNigeriaTodayIso } from '@/lib/datetime';

import { revalidatePath } from 'next/cache';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import {
  createAdminClient,
  isAdminClientConfigured,
} from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import {
  addStaffHistoryNoteSchema,
  changeStaffRoleSchema,
  changeStaffStatusSchema,
  createDepartmentSchema,
  createStaffSchema,
  resetStaffPasswordSchema,
  updateDepartmentSchema,
  updateStaffProfileSchema,
} from '@/lib/validations/staff';

export interface StaffActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function getAuthError(err: unknown): string {
  return err instanceof AuthorizationError ? err.message : 'Unauthorized.';
}

function normalizeOptional(value?: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function revalidateStaffPaths(staffId?: string) {
  revalidatePath('/portal/staff');
  revalidatePath('/portal/dashboard');
  revalidatePath('/portal/settings/permissions');
  revalidatePath('/portal/audit-logs');
  if (staffId) {
    revalidatePath(`/portal/staff/${staffId}`);
  }
}

export async function createStaffMemberAction(
  rawInput: unknown
): Promise<StaffActionResult<{ id: string }>> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO']);
    actorId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  if (!isAdminClientConfigured()) {
    return {
      ok: false,
      error:
        'Add SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) to .env.local and restart the dev server to create staff accounts.',
    };
  }

  const parsed = createStaffSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid staff account details.',
    };
  }

  const admin = createAdminClient();
  const { data: authData, error: authError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.temporaryPassword,
    email_confirm: true,
    user_metadata: {
      full_name: parsed.data.fullName,
    },
  });

  if (authError || !authData.user) {
    return {
      ok: false,
      error: `Could not create auth user: ${authError?.message ?? 'Unknown error.'}`,
    };
  }

  const newUserId = authData.user.id;
  const profilePayload = {
    id: newUserId,
    full_name: parsed.data.fullName,
    email: parsed.data.email,
    role_code: parsed.data.roleCode,
    account_status: 'active',
    phone: normalizeOptional(parsed.data.phone),
    job_title: normalizeOptional(parsed.data.jobTitle),
    department_id: normalizeOptional(parsed.data.departmentId),
    employee_code: normalizeOptional(parsed.data.employeeCode),
    employment_type: parsed.data.employmentType || null,
    hire_date: normalizeOptional(parsed.data.hireDate),
  };

  const { error: profileError } = await admin
    .from('profiles')
    .upsert(profilePayload, { onConflict: 'id' });

  if (profileError) {
    await admin.auth.admin.deleteUser(newUserId);
    if (profileError.code === '23505') {
      return {
        ok: false,
        error: 'That employee code or email is already assigned to another staff member.',
      };
    }
    return {
      ok: false,
      error: `Profile setup failed (${profileError.code ?? 'error'}): ${profileError.message}`,
    };
  }

  await Promise.all([
    admin.from('staff_history_logs').insert({
      staff_id: newUserId,
      actor_id: actorId,
      event_type: 'hired',
      summary: `Account created as ${parsed.data.roleCode} (${parsed.data.fullName})`,
      effective_date: normalizeOptional(parsed.data.hireDate) ?? getNigeriaTodayIso(),
      details: {
        role_code: parsed.data.roleCode,
        employee_code: normalizeOptional(parsed.data.employeeCode),
      },
    }),
    admin.from('audit_logs').insert({
      actor_id: actorId,
      actor_role: 'CEO',
      action: 'staff.created',
      entity_type: 'profiles',
      entity_id: newUserId,
      after_data: {
        email: parsed.data.email,
        full_name: parsed.data.fullName,
        role_code: parsed.data.roleCode,
      },
    }),
  ]);

  revalidateStaffPaths(newUserId);
  return { ok: true, data: { id: newUserId } };
}

export async function updateStaffProfileAction(
  rawInput: unknown
): Promise<StaffActionResult> {
  let actorId: string;
  let actorRole: 'CEO' | 'ADMIN' | 'SITE_SUPERVISOR';
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
    actorRole = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = updateStaffProfileSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid profile details.',
    };
  }

  const supabase = await createClient();
  const { data: target, error: targetError } = await supabase
    .from('profiles')
    .select('id, role_code')
    .eq('id', parsed.data.staffId)
    .maybeSingle();

  if (targetError || !target) {
    return { ok: false, error: 'Staff profile not found.' };
  }

  if (
    actorRole === 'ADMIN' &&
    target.role_code !== 'SITE_SUPERVISOR'
  ) {
    return {
      ok: false,
      error: 'Admin can only edit Site Supervisor HR profiles.',
    };
  }

  const updates = {
    full_name: parsed.data.fullName,
    phone: normalizeOptional(parsed.data.phone),
    job_title: normalizeOptional(parsed.data.jobTitle),
    department_id: normalizeOptional(parsed.data.departmentId),
    employee_code: normalizeOptional(parsed.data.employeeCode),
    employment_type: parsed.data.employmentType || null,
    hire_date: normalizeOptional(parsed.data.hireDate),
    emergency_contact_name: normalizeOptional(parsed.data.emergencyContactName),
    emergency_contact_phone: normalizeOptional(parsed.data.emergencyContactPhone),
    address: normalizeOptional(parsed.data.address),
    staff_notes: normalizeOptional(parsed.data.staffNotes),
  };

  const { error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', parsed.data.staffId);

  if (error) {
    if (error.code === '23505') {
      return {
        ok: false,
        error: 'That employee code is already assigned to another staff member.',
      };
    }
    return {
      ok: false,
      error: `Could not update profile (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  await supabase.from('staff_history_logs').insert({
    staff_id: parsed.data.staffId,
    actor_id: actorId,
    event_type: 'profile_updated',
    summary: `HR profile details updated by ${actorRole}.`,
    details: {
      updated_fields: Object.keys(updates),
    },
  });

  revalidateStaffPaths(parsed.data.staffId);
  return { ok: true };
}

export async function changeStaffStatusAction(
  rawInput: unknown
): Promise<StaffActionResult> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO']);
    actorId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = changeStaffStatusSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid status request.' };
  }

  if (parsed.data.staffId === actorId) {
    return {
      ok: false,
      error: 'You cannot suspend or alter the status of your own CEO account.',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .update({ account_status: parsed.data.status })
    .eq('id', parsed.data.staffId)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not update status (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return { ok: false, error: 'Staff profile not found.' };
  }

  revalidateStaffPaths(parsed.data.staffId);
  return { ok: true };
}

export async function changeStaffRoleAction(
  rawInput: unknown
): Promise<StaffActionResult> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = changeStaffRoleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid role request.' };
  }

  const supabase = await createClient();
  const { data: target, error: targetError } = await supabase
    .from('profiles')
    .select('id, role_code')
    .eq('id', parsed.data.staffId)
    .maybeSingle();

  if (targetError || !target) {
    return { ok: false, error: 'Staff profile not found.' };
  }
  if (target.role_code === 'CEO') {
    return { ok: false, error: 'The CEO role cannot be changed here.' };
  }
  if (target.role_code === parsed.data.roleCode) {
    return { ok: true };
  }

  const { error } = await supabase
    .from('profiles')
    .update({ role_code: parsed.data.roleCode })
    .eq('id', parsed.data.staffId);

  if (error) {
    return {
      ok: false,
      error: `Could not update role (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateStaffPaths(parsed.data.staffId);
  return { ok: true };
}

export async function resetStaffPasswordAction(
  rawInput: unknown
): Promise<StaffActionResult> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO']);
    actorId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  if (!isAdminClientConfigured()) {
    return {
      ok: false,
      error:
        'Add SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) to .env.local to reset passwords.',
    };
  }

  const parsed = resetStaffPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid password.',
    };
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(parsed.data.staffId, {
    password: parsed.data.newPassword,
  });

  if (error) {
    return {
      ok: false,
      error: `Password reset failed: ${error.message}`,
    };
  }

  await admin.from('audit_logs').insert({
    actor_id: actorId,
    actor_role: 'CEO',
    action: 'staff.password_reset',
    entity_type: 'profiles',
    entity_id: parsed.data.staffId,
  });

  revalidateStaffPaths(parsed.data.staffId);
  return { ok: true };
}

export async function createDepartmentAction(
  rawInput: unknown
): Promise<StaffActionResult> {
  try {
    await requireRole(['CEO', 'ADMIN']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = createDepartmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid department details.',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('departments').insert({
    name: parsed.data.name,
    description: normalizeOptional(parsed.data.description),
    is_active: true,
  });

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: 'A department with that name already exists.' };
    }
    return {
      ok: false,
      error: `Could not create department (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateStaffPaths();
  return { ok: true };
}

export async function updateDepartmentAction(
  rawInput: unknown
): Promise<StaffActionResult> {
  try {
    await requireRole(['CEO', 'ADMIN']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = updateDepartmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid department details.',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('departments')
    .update({
      name: parsed.data.name,
      description: normalizeOptional(parsed.data.description),
      is_active: parsed.data.isActive,
    })
    .eq('id', parsed.data.departmentId);

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: 'A department with that name already exists.' };
    }
    return {
      ok: false,
      error: `Could not update department (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateStaffPaths();
  return { ok: true };
}

export async function addStaffHistoryNoteAction(
  rawInput: unknown
): Promise<StaffActionResult> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = addStaffHistoryNoteSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid HR note.',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('staff_history_logs').insert({
    staff_id: parsed.data.staffId,
    actor_id: actorId,
    event_type: 'note',
    summary: parsed.data.summary,
    effective_date: parsed.data.effectiveDate,
  });

  if (error) {
    return {
      ok: false,
      error: `Could not add HR note (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateStaffPaths(parsed.data.staffId);
  return { ok: true };
}
