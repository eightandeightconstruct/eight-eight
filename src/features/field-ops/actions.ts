'use server';

import { revalidatePath } from 'next/cache';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  attachPhotoSchema,
  checkInSchema,
  checkOutSchema,
  createPhotoUploadSchema,
  deleteDraftReportSchema,
  deletePhotoSchema,
  saveFieldReportSchema,
  submitFieldReportSchema,
} from '@/lib/validations/field-ops';

export interface FieldActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

const MIME_TO_EXT: Record<'image/jpeg' | 'image/png' | 'image/webp', string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function getAuthError(err: unknown): string {
  return err instanceof AuthorizationError ? err.message : 'Unauthorized.';
}

function normalizeOptional(value?: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function checkInTodayAction(
  rawInput: unknown
): Promise<FieldActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = checkInSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid check-in details.',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('field_check_ins').insert({
    supervisor_id: userId,
    work_date: parsed.data.workDate,
    site_location: parsed.data.siteLocation,
    notes: normalizeOptional(parsed.data.notes),
  });

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: 'You have already checked in for today.' };
    }
    return {
      ok: false,
      error: `Check-in failed (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidatePath('/portal/dashboard');
  return { ok: true };
}

export async function checkOutTodayAction(
  rawInput: unknown
): Promise<FieldActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = checkOutSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid check-out request.',
    };
  }

  const supabase = await createClient();
  const updates: { checked_out_at: string; notes?: string | null } = {
    checked_out_at: new Date().toISOString(),
  };
  if (parsed.data.notes !== undefined) {
    updates.notes = normalizeOptional(parsed.data.notes);
  }

  const { error } = await supabase
    .from('field_check_ins')
    .update(updates)
    .eq('id', parsed.data.checkInId)
    .eq('supervisor_id', userId);

  if (error) {
    return {
      ok: false,
      error: `Check-out failed (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidatePath('/portal/dashboard');
  return { ok: true };
}

export async function saveFieldReportAction(
  rawInput: unknown
): Promise<FieldActionResult<{ id: string }>> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = saveFieldReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid field report details.',
    };
  }

  if (parsed.data.safetyIncident && !normalizeOptional(parsed.data.safetyNotes)) {
    return {
      ok: false,
      error: 'Add brief safety incident details before saving.',
    };
  }

  const targetStatus =
    parsed.data.intent === 'submit' ? 'submitted_to_admin' : 'draft';

  const payload = {
    report_date: parsed.data.reportDate,
    site_location: parsed.data.siteLocation,
    work_completed: parsed.data.workCompleted,
    workforce_count: parsed.data.workforceCount,
    weather_condition: normalizeOptional(parsed.data.weatherCondition),
    materials_used: normalizeOptional(parsed.data.materialsUsed),
    issues_or_blockers: normalizeOptional(parsed.data.issuesOrBlockers),
    safety_incident: parsed.data.safetyIncident,
    safety_notes: parsed.data.safetyIncident
      ? normalizeOptional(parsed.data.safetyNotes)
      : null,
    status: targetStatus,
  };

  const supabase = await createClient();

  if (parsed.data.reportId) {
    const { data, error } = await supabase
      .from('site_field_reports')
      .update(payload)
      .eq('id', parsed.data.reportId)
      .eq('supervisor_id', userId)
      .select('id')
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error: `Could not update report (${error.code ?? 'error'}): ${error.message}`,
      };
    }
    if (!data) {
      return {
        ok: false,
        error: 'Report not found or is already locked for review.',
      };
    }

    revalidatePath('/portal/field-reports');
    revalidatePath('/portal/dashboard');
    revalidatePath('/portal/audit-logs');
    return { ok: true, data: { id: data.id as string } };
  }

  const { data, error } = await supabase
    .from('site_field_reports')
    .insert({
      ...payload,
      supervisor_id: userId,
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: `Could not create report (${error?.code ?? 'error'}): ${
        error?.message ?? 'Unknown error.'
      }`,
    };
  }

  revalidatePath('/portal/field-reports');
  revalidatePath('/portal/dashboard');
  revalidatePath('/portal/audit-logs');
  return { ok: true, data: { id: data.id as string } };
}

export async function submitFieldReportAction(
  rawInput: unknown
): Promise<FieldActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = submitFieldReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid report identifier.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('site_field_reports')
    .update({ status: 'submitted_to_admin' })
    .eq('id', parsed.data.reportId)
    .eq('supervisor_id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not submit report (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return {
      ok: false,
      error: 'Only draft or returned reports can be submitted to Admin.',
    };
  }

  revalidatePath('/portal/field-reports');
  revalidatePath('/portal/dashboard');
  revalidatePath('/portal/audit-logs');
  return { ok: true };
}

export async function deleteDraftReportAction(
  rawInput: unknown
): Promise<FieldActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteDraftReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid report identifier.' };
  }

  const supabase = await createClient();
  const { data: photos } = await supabase
    .from('site_field_report_photos')
    .select('storage_path')
    .eq('report_id', parsed.data.reportId)
    .eq('supervisor_id', userId);

  const { data: deleted, error } = await supabase
    .from('site_field_reports')
    .delete()
    .eq('id', parsed.data.reportId)
    .eq('supervisor_id', userId)
    .eq('status', 'draft')
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not delete draft (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!deleted) {
    return { ok: false, error: 'Only your draft reports can be deleted.' };
  }

  const paths = (photos ?? []).map((p) => p.storage_path as string);
  if (paths.length > 0) {
    await supabase.storage.from('site-photos').remove(paths);
  }

  revalidatePath('/portal/field-reports');
  revalidatePath('/portal/dashboard');
  return { ok: true };
}

export async function createSitePhotoUploadUrlAction(
  rawInput: unknown
): Promise<FieldActionResult<{ path: string; signedUrl: string }>> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = createPhotoUploadSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid photo metadata.',
    };
  }

  const supabase = await createClient();
  const { data: report } = await supabase
    .from('site_field_reports')
    .select('id, status')
    .eq('id', parsed.data.reportId)
    .eq('supervisor_id', userId)
    .maybeSingle();

  if (
    !report ||
    (report.status !== 'draft' && report.status !== 'admin_rejected')
  ) {
    return {
      ok: false,
      error: 'Photos can only be added to your draft or returned reports.',
    };
  }

  const ext = MIME_TO_EXT[parsed.data.mimeType];
  const path = `${userId}/${parsed.data.reportId}/${crypto.randomUUID()}.${ext}`;

  const { data, error } = await supabase.storage
    .from('site-photos')
    .createSignedUploadUrl(path);

  if (error || !data) {
    return {
      ok: false,
      error: `Could not prepare upload URL: ${error?.message ?? 'Storage error.'}`,
    };
  }

  return {
    ok: true,
    data: { path: data.path, signedUrl: data.signedUrl },
  };
}

export async function attachSitePhotoAction(
  rawInput: unknown
): Promise<FieldActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = attachPhotoSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid photo details.',
    };
  }

  const expectedPrefix = `${userId}/${parsed.data.reportId}/`;
  if (!parsed.data.storagePath.startsWith(expectedPrefix)) {
    return { ok: false, error: 'Invalid storage path for this report.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('site_field_report_photos').insert({
    report_id: parsed.data.reportId,
    supervisor_id: userId,
    storage_path: parsed.data.storagePath,
    original_filename: parsed.data.originalFilename,
    mime_type: parsed.data.mimeType,
    size_bytes: parsed.data.sizeBytes,
    caption: normalizeOptional(parsed.data.caption),
  });

  if (error) {
    return {
      ok: false,
      error: `Photo record failed (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidatePath('/portal/field-reports');
  revalidatePath('/portal/dashboard');
  return { ok: true };
}

export async function deleteSitePhotoAction(
  rawInput: unknown
): Promise<FieldActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deletePhotoSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid photo identifier.' };
  }

  const supabase = await createClient();
  const { data: photo, error: fetchError } = await supabase
    .from('site_field_report_photos')
    .select('id, storage_path')
    .eq('id', parsed.data.photoId)
    .eq('supervisor_id', userId)
    .maybeSingle();

  if (fetchError || !photo) {
    return { ok: false, error: 'Photo not found.' };
  }

  const { error: deleteError } = await supabase
    .from('site_field_report_photos')
    .delete()
    .eq('id', photo.id)
    .eq('supervisor_id', userId);

  if (deleteError) {
    return {
      ok: false,
      error: `Could not delete photo (${deleteError.code ?? 'error'}): ${deleteError.message}`,
    };
  }

  await supabase.storage.from('site-photos').remove([photo.storage_path as string]);

  revalidatePath('/portal/field-reports');
  revalidatePath('/portal/dashboard');
  return { ok: true };
}