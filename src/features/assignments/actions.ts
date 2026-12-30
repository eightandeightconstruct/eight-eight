'use server';

import { randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  ASSIGNMENT_EVIDENCE_BUCKET,
  EVIDENCE_LIMITS,
  addTargetItemSchema,
  createAssignmentSchema,
  deleteAssignmentSchema,
  deleteEvidenceSchema,
  deleteTargetItemSchema,
  prepareEvidenceUploadSchema,
  registerEvidenceSchema,
  resolveEvidenceExtension,
  resolveEvidenceMediaType,
  reviewAssignmentSchema,
  toggleRequireEvidenceSchema,
  updateAssignmentProgressSchema,
  updateTargetItemSchema,
} from '@/lib/validations/assignments';
import type { UserRole } from '@/types/roles';

export interface AssignmentActionResult<T = undefined> {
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

function isEditableStatus(status: string): boolean {
  return status === 'assigned' || status === 'in_progress' || status === 'returned';
}

function revalidateAssignmentPaths(assignmentId?: string) {
  revalidatePath('/portal/assignments');
  revalidatePath('/portal/projects');
  revalidatePath('/portal/projects/[id]', 'page');
  revalidatePath('/portal/dashboard');
  revalidatePath('/portal/audit-logs');
  if (assignmentId) {
    revalidatePath(`/portal/assignments/${assignmentId}`);
  }
}

export async function createAssignmentAction(
  rawInput: unknown
): Promise<AssignmentActionResult<{ id: string }>> {
  let actorId: string;
  let role: UserRole;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = createAssignmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid assignment details.',
    };
  }

  const supabase = await createClient();

  if (role === 'ADMIN') {
    const { data: targetProfile } = await supabase
      .from('profiles')
      .select('role_code, account_status')
      .eq('id', parsed.data.assignedTo)
      .maybeSingle();

    if (
      !targetProfile ||
      targetProfile.role_code !== 'SITE_SUPERVISOR' ||
      targetProfile.account_status !== 'active'
    ) {
      return {
        ok: false,
        error: 'Admin can only delegate assignments to active Site Supervisors.',
      };
    }
  }

  const { data: created, error } = await supabase
    .from('work_assignments')
    .insert({
      title: parsed.data.title,
      description: normalizeOptional(parsed.data.description),
      site_location: parsed.data.siteLocation,
      project_id: normalizeOptional(parsed.data.projectId),
      department_id: normalizeOptional(parsed.data.departmentId),
      assigned_to: parsed.data.assignedTo,
      assigned_by: actorId,
      target_date: parsed.data.targetDate,
      due_time: normalizeOptional(parsed.data.dueTime),
      priority: parsed.data.priority,
      status: 'assigned',
      daily_target_summary: normalizeOptional(parsed.data.dailyTargetSummary),
      target_metric_label: normalizeOptional(parsed.data.targetMetricLabel),
      target_quantity: parsed.data.targetQuantity ?? null,
      require_evidence: Boolean(parsed.data.requireEvidence),
    })
    .select('id')
    .single();

  if (error || !created) {
    return {
      ok: false,
      error: `Could not create assignment (${error?.code ?? 'error'}): ${
        error?.message ?? 'Unknown error.'
      }`,
    };
  }

  const assignmentId = created.id as string;
  const targets = parsed.data.targets ?? [];

  if (targets.length > 0) {
    const rows = targets.map((t, index) => ({
      assignment_id: assignmentId,
      title: t.title,
      unit: normalizeOptional(t.unit),
      target_value: t.targetValue ?? null,
      actual_value: 0,
      is_completed: false,
      sort_order: index,
    }));

    const { error: targetError } = await supabase
      .from('assignment_targets')
      .insert(rows);

    if (targetError) {
      revalidateAssignmentPaths(assignmentId);
      return {
        ok: false,
        error: `Assignment created, but checklist targets failed (${targetError.code ?? 'error'}): ${targetError.message}`,
        data: { id: assignmentId },
      };
    }
  }

  revalidateAssignmentPaths(assignmentId);
  return { ok: true, data: { id: assignmentId } };
}

export async function updateAssignmentProgressAction(
  rawInput: unknown
): Promise<AssignmentActionResult> {
  let userId: string;
  try {
    // Both Site Supervisor and Admin (when assigned by CEO to perform the task)
    const session = await requireRole(['SITE_SUPERVISOR', 'ADMIN']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = updateAssignmentProgressSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid progress update.',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('work_assignments')
    .update({
      status: parsed.data.status,
      completed_quantity: parsed.data.completedQuantity,
      supervisor_note: normalizeOptional(parsed.data.supervisorNote),
    })
    .eq('id', parsed.data.assignmentId)
    .eq('assigned_to', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not save progress (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return {
      ok: false,
      error: 'Only the assigned person can update progress while this task is open.',
    };
  }

  revalidateAssignmentPaths(parsed.data.assignmentId);
  return { ok: true };
}

export async function reviewAssignmentAction(
  rawInput: unknown
): Promise<AssignmentActionResult> {
  let actorId: string;
  let role: UserRole;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = reviewAssignmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid review action.',
    };
  }

  const { assignmentId, decision, reviewNote } = parsed.data;

  if (decision === 'returned' && (!reviewNote || reviewNote.trim().length < 3)) {
    return {
      ok: false,
      error: 'Add a short note explaining what needs to be corrected.',
    };
  }

  if (
    role === 'ADMIN' &&
    (decision === 'completed' || decision === 'cancelled' || decision === 'in_progress')
  ) {
    return {
      ok: false,
      error: 'Admin can only Verify & Send to CEO or Return for Correction.',
    };
  }

  if (role === 'CEO' && decision === 'admin_verified') {
    return {
      ok: false,
      error: 'Use Final Approve (Mark Completed) as CEO.',
    };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('work_assignments')
    .select('id, assigned_to, status')
    .eq('id', assignmentId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: 'Assignment not found.' };
  }

  if (role === 'ADMIN') {
    if (existing.assigned_to === actorId) {
      return {
        ok: false,
        error: 'You cannot review your own assignment. Submit it to the CEO instead.',
      };
    }
    if (existing.status !== 'submitted_for_review') {
      return {
        ok: false,
        error: 'Admin can only verify or return assignments currently awaiting review.',
      };
    }
  }

  const updates: { status: string; review_note?: string | null } = {
    status: decision,
  };
  if (reviewNote !== undefined) {
    updates.review_note = normalizeOptional(reviewNote);
  }

  const { data, error } = await supabase
    .from('work_assignments')
    .update(updates)
    .eq('id', assignmentId)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Review action failed (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return { ok: false, error: 'Assignment not found.' };
  }

  revalidateAssignmentPaths(assignmentId);
  return { ok: true };
}

export async function toggleAssignmentRequireEvidenceAction(
  rawInput: unknown
): Promise<AssignmentActionResult> {
  let actorId: string;
  let role: UserRole;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = toggleRequireEvidenceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid proof requirement request.' };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('work_assignments')
    .select('id, assigned_by, assigned_to, status')
    .eq('id', parsed.data.assignmentId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: 'Assignment not found.' };
  }

  if (
    role === 'ADMIN' &&
    (existing.assigned_by !== actorId ||
      existing.assigned_to === actorId ||
      existing.status === 'completed' ||
      existing.status === 'cancelled')
  ) {
    return {
      ok: false,
      error: 'Only the CEO can change proof requirements on CEO-assigned or closed tasks.',
    };
  }

  const { data, error } = await supabase
    .from('work_assignments')
    .update({ require_evidence: parsed.data.requireEvidence })
    .eq('id', parsed.data.assignmentId)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not update proof requirement (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return { ok: false, error: 'Assignment not found.' };
  }

  revalidateAssignmentPaths(parsed.data.assignmentId);
  return { ok: true };
}

export async function deleteAssignmentAction(
  rawInput: unknown
): Promise<AssignmentActionResult> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteAssignmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid assignment identifier.' };
  }

  const supabase = await createClient();
  const { data: mediaRows } = await supabase
    .from('assignment_evidence')
    .select('storage_path')
    .eq('assignment_id', parsed.data.assignmentId);

  const { error } = await supabase
    .from('work_assignments')
    .delete()
    .eq('id', parsed.data.assignmentId);

  if (error) {
    return {
      ok: false,
      error: `Could not delete assignment (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  const paths = (mediaRows ?? [])
    .map((r) => r.storage_path as string)
    .filter(Boolean);
  if (paths.length > 0) {
    await supabase.storage.from(ASSIGNMENT_EVIDENCE_BUCKET).remove(paths);
  }

  revalidateAssignmentPaths(parsed.data.assignmentId);
  return { ok: true };
}

export async function addTargetItemAction(
  rawInput: unknown
): Promise<AssignmentActionResult> {
  let actorId: string;
  let role: UserRole;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = addTargetItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid target item.',
    };
  }

  const supabase = await createClient();
  const { data: assignment } = await supabase
    .from('work_assignments')
    .select('id, assigned_by, assigned_to, status')
    .eq('id', parsed.data.assignmentId)
    .maybeSingle();

  if (!assignment) {
    return { ok: false, error: 'Assignment not found.' };
  }

  if (
    role === 'ADMIN' &&
    (assignment.assigned_by !== actorId ||
      assignment.assigned_to === actorId ||
      assignment.status === 'completed' ||
      assignment.status === 'cancelled')
  ) {
    return {
      ok: false,
      error: 'Only the CEO can modify checklist targets on this assignment.',
    };
  }

  const { data: existing } = await supabase
    .from('assignment_targets')
    .select('sort_order')
    .eq('assignment_id', parsed.data.assignmentId)
    .order('sort_order', { ascending: false })
    .limit(1);

  const firstExisting = existing?.[0];
  const nextSort = firstExisting ? Number(firstExisting.sort_order) + 1 : 0;

  const { error } = await supabase.from('assignment_targets').insert({
    assignment_id: parsed.data.assignmentId,
    title: parsed.data.title,
    unit: normalizeOptional(parsed.data.unit),
    target_value: parsed.data.targetValue ?? null,
    actual_value: 0,
    is_completed: false,
    sort_order: nextSort,
  });

  if (error) {
    return {
      ok: false,
      error: `Could not add target (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateAssignmentPaths(parsed.data.assignmentId);
  return { ok: true };
}

export async function updateTargetItemAction(
  rawInput: unknown
): Promise<AssignmentActionResult> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO', 'ADMIN', 'SITE_SUPERVISOR']);
    actorId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = updateTargetItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid target update.',
    };
  }

  const supabase = await createClient();
  const { data: assignment } = await supabase
    .from('work_assignments')
    .select('id, assigned_to, status')
    .eq('id', parsed.data.assignmentId)
    .maybeSingle();

  if (!assignment || assignment.assigned_to !== actorId) {
    return {
      ok: false,
      error: 'Only the assigned performer can tick or update checklist items.',
    };
  }
  if (!isEditableStatus(assignment.status as string)) {
    return {
      ok: false,
      error: 'Checklist is locked while awaiting review or after completion.',
    };
  }

  const { data, error } = await supabase
    .from('assignment_targets')
    .update({
      is_completed: parsed.data.isCompleted,
      actual_value: parsed.data.actualValue,
    })
    .eq('id', parsed.data.targetId)
    .eq('assignment_id', parsed.data.assignmentId)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not update target (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return { ok: false, error: 'Target item not found or locked.' };
  }

  revalidateAssignmentPaths(parsed.data.assignmentId);
  return { ok: true };
}

export async function deleteTargetItemAction(
  rawInput: unknown
): Promise<AssignmentActionResult> {
  let actorId: string;
  let role: UserRole;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteTargetItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid target identifier.' };
  }

  const supabase = await createClient();
  const { data: assignment } = await supabase
    .from('work_assignments')
    .select('id, assigned_by, assigned_to, status')
    .eq('id', parsed.data.assignmentId)
    .maybeSingle();

  if (!assignment) {
    return { ok: false, error: 'Assignment not found.' };
  }

  if (
    role === 'ADMIN' &&
    (assignment.assigned_by !== actorId ||
      assignment.assigned_to === actorId ||
      assignment.status === 'completed' ||
      assignment.status === 'cancelled')
  ) {
    return {
      ok: false,
      error: 'Only the CEO can remove checklist targets on this assignment.',
    };
  }

  const { error } = await supabase
    .from('assignment_targets')
    .delete()
    .eq('id', parsed.data.targetId)
    .eq('assignment_id', parsed.data.assignmentId);

  if (error) {
    return {
      ok: false,
      error: `Could not delete target (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateAssignmentPaths(parsed.data.assignmentId);
  return { ok: true };
}

export async function prepareAssignmentEvidenceUploadAction(
  rawInput: unknown
): Promise<AssignmentActionResult<{ signedUrl: string; storagePath: string }>> {
  let userId: string;
  let role: UserRole;
  try {
    const session = await requireRole(['CEO', 'ADMIN', 'SITE_SUPERVISOR']);
    userId = session.userId;
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = prepareEvidenceUploadSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid file details.',
    };
  }

  const mediaType = resolveEvidenceMediaType(parsed.data.mimeType);
  if (
    mediaType === 'image' &&
    parsed.data.fileSizeBytes > EVIDENCE_LIMITS.maxImageBytes
  ) {
    return { ok: false, error: 'Photos must be 10 MB or smaller.' };
  }
  if (
    mediaType === 'video' &&
    parsed.data.fileSizeBytes > EVIDENCE_LIMITS.maxVideoBytes
  ) {
    return { ok: false, error: 'Videos must be 50 MB or smaller.' };
  }

  const supabase = await createClient();
  const { data: assignment } = await supabase
    .from('work_assignments')
    .select('id, assigned_to, status')
    .eq('id', parsed.data.assignmentId)
    .maybeSingle();

  if (!assignment) {
    return { ok: false, error: 'Assignment not found.' };
  }

  if (role !== 'CEO') {
    if (assignment.assigned_to !== userId) {
      return {
        ok: false,
        error: 'Only the assigned performer or CEO can upload site proof.',
      };
    }
    if (!isEditableStatus(assignment.status as string)) {
      return {
        ok: false,
        error: 'Proof uploads are locked while awaiting review or after completion.',
      };
    }
  }

  const { count, error: countError } = await supabase
    .from('assignment_evidence')
    .select('id', { count: 'exact', head: true })
    .eq('assignment_id', parsed.data.assignmentId);

  if (countError) {
    return {
      ok: false,
      error: `Run Phase 07B database migration first (${countError.code ?? 'error'}).`,
    };
  }

  if ((count ?? 0) >= EVIDENCE_LIMITS.maxFilesPerAssignment) {
    return {
      ok: false,
      error: `Maximum of ${EVIDENCE_LIMITS.maxFilesPerAssignment} photos/videos per assignment reached.`,
    };
  }

  const ext = resolveEvidenceExtension(parsed.data.mimeType);
  const storagePath = `${parsed.data.assignmentId}/${userId}/${randomUUID()}.${ext}`;

  const { data: signed, error: signError } = await supabase.storage
    .from(ASSIGNMENT_EVIDENCE_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (signError || !signed?.signedUrl) {
    return {
      ok: false,
      error: `Could not prepare upload (${signError?.message ?? 'Storage error'}).`,
    };
  }

  return {
    ok: true,
    data: {
      signedUrl: signed.signedUrl,
      storagePath: signed.path ?? storagePath,
    },
  };
}

export async function registerAssignmentEvidenceAction(
  rawInput: unknown
): Promise<AssignmentActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['CEO', 'ADMIN', 'SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = registerEvidenceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid evidence metadata.',
    };
  }

  const expectedPrefix = `${parsed.data.assignmentId}/${userId}/`;
  if (!parsed.data.storagePath.startsWith(expectedPrefix)) {
    return { ok: false, error: 'Invalid storage path for this upload.' };
  }

  const mediaType = resolveEvidenceMediaType(parsed.data.mimeType);
  if (
    mediaType === 'image' &&
    parsed.data.fileSizeBytes > EVIDENCE_LIMITS.maxImageBytes
  ) {
    return { ok: false, error: 'Photos must be 10 MB or smaller.' };
  }

  const supabase = await createClient();
  const lastSlash = parsed.data.storagePath.lastIndexOf('/');
  const folder = parsed.data.storagePath.slice(0, lastSlash);
  const objectName = parsed.data.storagePath.slice(lastSlash + 1);

  const { data: listed, error: listError } = await supabase.storage
    .from(ASSIGNMENT_EVIDENCE_BUCKET)
    .list(folder, { search: objectName });

  if (listError || !listed?.some((item) => item.name === objectName)) {
    return {
      ok: false,
      error: 'Uploaded file could not be verified in storage. Please try again.',
    };
  }

  const { error } = await supabase.from('assignment_evidence').insert({
    assignment_id: parsed.data.assignmentId,
    uploaded_by: userId,
    storage_path: parsed.data.storagePath,
    media_type: mediaType,
    mime_type: parsed.data.mimeType,
    file_name: parsed.data.fileName,
    file_size_bytes: parsed.data.fileSizeBytes,
    caption: normalizeOptional(parsed.data.caption),
  });

  if (error) {
    await supabase.storage
      .from(ASSIGNMENT_EVIDENCE_BUCKET)
      .remove([parsed.data.storagePath]);
    return {
      ok: false,
      error: `Could not save proof record (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateAssignmentPaths(parsed.data.assignmentId);
  return { ok: true };
}

export async function deleteAssignmentEvidenceAction(
  rawInput: unknown
): Promise<AssignmentActionResult> {
  let actorId: string;
  let role: UserRole;
  try {
    const session = await requireRole(['CEO', 'ADMIN', 'SITE_SUPERVISOR']);
    actorId = session.userId;
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteEvidenceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid proof item.' };
  }

  const supabase = await createClient();
  const [{ data: ev }, { data: assignment }] = await Promise.all([
    supabase
      .from('assignment_evidence')
      .select('id, uploaded_by, storage_path')
      .eq('id', parsed.data.evidenceId)
      .eq('assignment_id', parsed.data.assignmentId)
      .maybeSingle(),
    supabase
      .from('work_assignments')
      .select('id, assigned_to, status')
      .eq('id', parsed.data.assignmentId)
      .maybeSingle(),
  ]);

  if (!ev || !assignment) {
    return { ok: false, error: 'Proof item not found.' };
  }

  if (role !== 'CEO') {
    if (
      assignment.assigned_to !== actorId ||
      ev.uploaded_by !== actorId ||
      !isEditableStatus(assignment.status as string)
    ) {
      return {
        ok: false,
        error: 'Only the CEO (or the assignee before submission) can remove site proof.',
      };
    }
  }

  const { data: deleted, error } = await supabase
    .from('assignment_evidence')
    .delete()
    .eq('id', parsed.data.evidenceId)
    .eq('assignment_id', parsed.data.assignmentId)
    .select('id, storage_path')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not delete proof (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!deleted) {
    return { ok: false, error: 'Proof item not found or locked.' };
  }

  if (deleted.storage_path) {
    await supabase.storage
      .from(ASSIGNMENT_EVIDENCE_BUCKET)
      .remove([deleted.storage_path as string]);
  }

  revalidateAssignmentPaths(parsed.data.assignmentId);
  return { ok: true };
}