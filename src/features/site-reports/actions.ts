'use server';

import { randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  REPORT_EVIDENCE_LIMITS,
  SITE_REPORT_EVIDENCE_BUCKET,
  approveSiteReportSchema,
  createSiteReportSchema,
  deleteReportEvidenceSchema,
  deleteSiteReportSchema,
  prepareReportEvidenceUploadSchema,
  registerReportEvidenceSchema,
  resolveReportExtension,
  resolveReportMediaType,
  returnSiteReportSchema,
  submitSiteReportSchema,
  toggleReportRequireEvidenceSchema,
  updateSiteReportSchema,
  verifySiteReportSchema,
} from '@/lib/validations/site-reports';
import type { UserRole } from '@/types/roles';

export interface SiteReportActionResult<T = undefined> {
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

function isEditableReportStatus(status: string): boolean {
  return status === 'draft' || status === 'returned';
}

function revalidateReportPaths(reportId?: string) {
  revalidatePath('/portal/field-reports');
  revalidatePath('/portal/projects');
  revalidatePath('/portal/projects/[id]', 'page');
  revalidatePath('/portal/dashboard');
  revalidatePath('/portal/audit-logs');
  if (reportId) {
    revalidatePath(`/portal/field-reports/${reportId}`);
  }
}

export async function createSiteReportAction(
  rawInput: unknown
): Promise<SiteReportActionResult<{ id: string }>> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = createSiteReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid report details.',
    };
  }

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from('site_reports')
    .insert({
      title: parsed.data.title,
      site_location: parsed.data.siteLocation,
      report_date: parsed.data.reportDate,
      shift_label: parsed.data.shiftLabel,
      weather_condition: normalizeOptional(parsed.data.weatherCondition),
      headcount: parsed.data.headcount,
      assignment_id: normalizeOptional(parsed.data.assignmentId),
      project_id: normalizeOptional(parsed.data.projectId),
      department_id: normalizeOptional(parsed.data.departmentId),
      work_completed_summary: parsed.data.workCompletedSummary,
      materials_used: normalizeOptional(parsed.data.materialsUsed),
      equipment_notes: normalizeOptional(parsed.data.equipmentNotes),
      safety_incidents: normalizeOptional(parsed.data.safetyIncidents),
      blockers_or_risks: normalizeOptional(parsed.data.blockersOrRisks),
      next_day_plan: normalizeOptional(parsed.data.nextDayPlan),
      require_evidence: true,
      status: 'draft',
      submitted_by: userId,
    })
    .select('id')
    .single();

  if (error || !created) {
    return {
      ok: false,
      error: `Could not create site report (${error?.code ?? 'error'}): ${
        error?.message ?? 'Unknown error.'
      }`,
    };
  }

  const id = created.id as string;
  revalidateReportPaths(id);
  return { ok: true, data: { id } };
}

export async function updateSiteReportAction(
  rawInput: unknown
): Promise<SiteReportActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = updateSiteReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid report update.',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('site_reports')
    .update({
      title: parsed.data.title,
      site_location: parsed.data.siteLocation,
      report_date: parsed.data.reportDate,
      shift_label: parsed.data.shiftLabel,
      weather_condition: normalizeOptional(parsed.data.weatherCondition),
      headcount: parsed.data.headcount,
      assignment_id: normalizeOptional(parsed.data.assignmentId),
      ...(parsed.data.projectId !== undefined
        ? { project_id: normalizeOptional(parsed.data.projectId) }
        : {}),
      department_id: normalizeOptional(parsed.data.departmentId),
      work_completed_summary: parsed.data.workCompletedSummary,
      materials_used: normalizeOptional(parsed.data.materialsUsed),
      equipment_notes: normalizeOptional(parsed.data.equipmentNotes),
      safety_incidents: normalizeOptional(parsed.data.safetyIncidents),
      blockers_or_risks: normalizeOptional(parsed.data.blockersOrRisks),
      next_day_plan: normalizeOptional(parsed.data.nextDayPlan),
    })
    .eq('id', parsed.data.reportId)
    .eq('submitted_by', userId)
    .in('status', ['draft', 'returned'])
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not save report (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return {
      ok: false,
      error: 'Only your own Draft or Returned reports can be edited.',
    };
  }

  revalidateReportPaths(parsed.data.reportId);
  return { ok: true };
}

export async function submitSiteReportAction(
  rawInput: unknown
): Promise<SiteReportActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = submitSiteReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid report ID.' };
  }

  const supabase = await createClient();
  const { data: report } = await supabase
    .from('site_reports')
    .select('id, submitted_by, status, require_evidence')
    .eq('id', parsed.data.reportId)
    .maybeSingle();

  if (!report || report.submitted_by !== userId) {
    return { ok: false, error: 'Report not found.' };
  }
  if (!isEditableReportStatus(report.status as string)) {
    return {
      ok: false,
      error: 'This report has already been submitted and is locked.',
    };
  }

  if (report.require_evidence) {
    const { count } = await supabase
      .from('site_report_evidence')
      .select('id', { count: 'exact', head: true })
      .eq('report_id', parsed.data.reportId);

    if ((count ?? 0) === 0) {
      return {
        ok: false,
        error: 'Attach at least one photo or video proof before submitting to Admin.',
      };
    }
  }

  const { error } = await supabase
    .from('site_reports')
    .update({ status: 'submitted_for_review' })
    .eq('id', parsed.data.reportId)
    .eq('submitted_by', userId);

  if (error) {
    return {
      ok: false,
      error: `Could not submit report (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateReportPaths(parsed.data.reportId);
  return { ok: true };
}

export async function verifySiteReportAction(
  rawInput: unknown
): Promise<SiteReportActionResult> {
  try {
    await requireRole(['ADMIN']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = verifySiteReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid verification request.',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('site_reports')
    .update({
      status: 'admin_verified',
      verify_note: normalizeOptional(parsed.data.verifyNote),
    })
    .eq('id', parsed.data.reportId)
    .eq('status', 'submitted_for_review')
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not verify report (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return {
      ok: false,
      error: 'Report must be in Awaiting Admin Verify status before verifying.',
    };
  }

  revalidateReportPaths(parsed.data.reportId);
  return { ok: true };
}

export async function returnSiteReportAction(
  rawInput: unknown
): Promise<SiteReportActionResult> {
  let role: UserRole;
  try {
    const session = await requireRole(['ADMIN', 'CEO']);
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = returnSiteReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        'Explain what needs to be corrected before returning.',
    };
  }

  const allowedPrior =
    role === 'ADMIN'
      ? ['submitted_for_review']
      : ['submitted_for_review', 'admin_verified'];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('site_reports')
    .update({
      status: 'returned',
      review_note: parsed.data.reviewNote,
    })
    .eq('id', parsed.data.reportId)
    .in('status', allowedPrior)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not return report (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return {
      ok: false,
      error: 'This report cannot be returned in its current status.',
    };
  }

  revalidateReportPaths(parsed.data.reportId);
  return { ok: true };
}

export async function approveSiteReportAction(
  rawInput: unknown
): Promise<SiteReportActionResult> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = approveSiteReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid approval request.',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('site_reports')
    .update({
      status: 'approved',
      approval_note: normalizeOptional(parsed.data.approvalNote),
    })
    .eq('id', parsed.data.reportId)
    .eq('status', 'admin_verified')
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not approve report (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return {
      ok: false,
      error: 'Mandatory chain: report must be verified by Admin before CEO Final Approval.',
    };
  }

  revalidateReportPaths(parsed.data.reportId);
  return { ok: true };
}

export async function toggleReportRequireEvidenceAction(
  rawInput: unknown
): Promise<SiteReportActionResult> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = toggleReportRequireEvidenceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid proof requirement request.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('site_reports')
    .update({ require_evidence: parsed.data.requireEvidence })
    .eq('id', parsed.data.reportId)
    .neq('status', 'approved')
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not update proof requirement (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!data) {
    return { ok: false, error: 'Report not found or already closed.' };
  }

  revalidateReportPaths(parsed.data.reportId);
  return { ok: true };
}

export async function deleteSiteReportAction(
  rawInput: unknown
): Promise<SiteReportActionResult> {
  let actorId: string;
  let role: UserRole;
  try {
    const session = await requireRole(['CEO', 'SITE_SUPERVISOR']);
    actorId = session.userId;
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteSiteReportSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid report ID.' };
  }

  const supabase = await createClient();
  const { data: report } = await supabase
    .from('site_reports')
    .select('id, submitted_by, status')
    .eq('id', parsed.data.reportId)
    .maybeSingle();

  if (!report) {
    return { ok: false, error: 'Site report not found.' };
  }

  if (
    role === 'SITE_SUPERVISOR' &&
    (report.submitted_by !== actorId || report.status !== 'draft')
  ) {
    return {
      ok: false,
      error: 'Site Supervisors can only delete their own Draft reports.',
    };
  }

  const { data: mediaRows } = await supabase
    .from('site_report_evidence')
    .select('storage_path')
    .eq('report_id', parsed.data.reportId);

  const paths = (mediaRows ?? [])
    .map((r) => r.storage_path as string)
    .filter(Boolean);

  // Remove storage objects first while the report row still satisfies storage RLS for Supervisors
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from(SITE_REPORT_EVIDENCE_BUCKET)
      .remove(paths);
    if (storageError && role !== 'CEO') {
      return {
        ok: false,
        error: `Could not clean up proof files (${storageError.message}).`,
      };
    }
  }

  const { error } = await supabase
    .from('site_reports')
    .delete()
    .eq('id', parsed.data.reportId);

  if (error) {
    return {
      ok: false,
      error: `Could not delete report (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateReportPaths(parsed.data.reportId);
  return { ok: true };
}

export async function prepareSiteReportEvidenceUploadAction(
  rawInput: unknown
): Promise<SiteReportActionResult<{ signedUrl: string; storagePath: string }>> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = prepareReportEvidenceUploadSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid file details.',
    };
  }

  const mediaType = resolveReportMediaType(parsed.data.mimeType);
  if (
    mediaType === 'image' &&
    parsed.data.fileSizeBytes > REPORT_EVIDENCE_LIMITS.maxImageBytes
  ) {
    return { ok: false, error: 'Photos must be 10 MB or smaller.' };
  }
  if (
    mediaType === 'video' &&
    parsed.data.fileSizeBytes > REPORT_EVIDENCE_LIMITS.maxVideoBytes
  ) {
    return { ok: false, error: 'Videos must be 50 MB or smaller.' };
  }

  const supabase = await createClient();
  const { data: report } = await supabase
    .from('site_reports')
    .select('id, submitted_by, status')
    .eq('id', parsed.data.reportId)
    .maybeSingle();

  if (!report || report.submitted_by !== userId) {
    return { ok: false, error: 'Report not found.' };
  }
  if (!isEditableReportStatus(report.status as string)) {
    return {
      ok: false,
      error: 'Proof uploads are locked while under review or after approval.',
    };
  }

  const { count, error: countError } = await supabase
    .from('site_report_evidence')
    .select('id', { count: 'exact', head: true })
    .eq('report_id', parsed.data.reportId);

  if (countError) {
    return {
      ok: false,
      error: `Run Phase 08 database migration first (${countError.code ?? 'error'}).`,
    };
  }

  if ((count ?? 0) >= REPORT_EVIDENCE_LIMITS.maxFilesPerReport) {
    return {
      ok: false,
      error: `Maximum of ${REPORT_EVIDENCE_LIMITS.maxFilesPerReport} photos/videos per report reached.`,
    };
  }

  const ext = resolveReportExtension(parsed.data.mimeType);
  const storagePath = `${parsed.data.reportId}/${userId}/${randomUUID()}.${ext}`;

  const { data: signed, error: signError } = await supabase.storage
    .from(SITE_REPORT_EVIDENCE_BUCKET)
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

export async function registerSiteReportEvidenceAction(
  rawInput: unknown
): Promise<SiteReportActionResult> {
  let userId: string;
  try {
    const session = await requireRole(['SITE_SUPERVISOR']);
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = registerReportEvidenceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid evidence metadata.',
    };
  }

  const expectedPrefix = `${parsed.data.reportId}/${userId}/`;
  if (!parsed.data.storagePath.startsWith(expectedPrefix)) {
    return { ok: false, error: 'Invalid storage path for this upload.' };
  }

  const mediaType = resolveReportMediaType(parsed.data.mimeType);
  if (
    mediaType === 'image' &&
    parsed.data.fileSizeBytes > REPORT_EVIDENCE_LIMITS.maxImageBytes
  ) {
    return { ok: false, error: 'Photos must be 10 MB or smaller.' };
  }
  if (
    mediaType === 'video' &&
    parsed.data.fileSizeBytes > REPORT_EVIDENCE_LIMITS.maxVideoBytes
  ) {
    return { ok: false, error: 'Videos must be 50 MB or smaller.' };
  }

  const supabase = await createClient();
  const lastSlash = parsed.data.storagePath.lastIndexOf('/');
  const folder = parsed.data.storagePath.slice(0, lastSlash);
  const objectName = parsed.data.storagePath.slice(lastSlash + 1);

  const { data: listed, error: listError } = await supabase.storage
    .from(SITE_REPORT_EVIDENCE_BUCKET)
    .list(folder, { search: objectName });

  const matchedFile = listed?.find((item) => item.name === objectName);
  if (listError || !matchedFile) {
    return {
      ok: false,
      error: 'Uploaded file could not be verified in storage. Please try again.',
    };
  }

  const actualSizeRaw = (matchedFile.metadata as { size?: unknown } | null)?.size;
  const actualSize =
    typeof actualSizeRaw === 'number' && actualSizeRaw > 0
      ? actualSizeRaw
      : parsed.data.fileSizeBytes;

  const { error } = await supabase.from('site_report_evidence').insert({
    report_id: parsed.data.reportId,
    uploaded_by: userId,
    storage_path: parsed.data.storagePath,
    media_type: mediaType,
    mime_type: parsed.data.mimeType,
    file_name: parsed.data.fileName,
    file_size_bytes: actualSize,
    caption: normalizeOptional(parsed.data.caption),
  });

  if (error) {
    await supabase.storage
      .from(SITE_REPORT_EVIDENCE_BUCKET)
      .remove([parsed.data.storagePath]);
    return {
      ok: false,
      error: `Could not save proof record (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateReportPaths(parsed.data.reportId);
  return { ok: true };
}

export async function deleteSiteReportEvidenceAction(
  rawInput: unknown
): Promise<SiteReportActionResult> {
  let actorId: string;
  let role: UserRole;
  try {
    const session = await requireRole(['CEO', 'SITE_SUPERVISOR']);
    actorId = session.userId;
    role = session.profile.role_code;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteReportEvidenceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid proof item.' };
  }

  const supabase = await createClient();
  const [{ data: ev }, { data: report }] = await Promise.all([
    supabase
      .from('site_report_evidence')
      .select('id, uploaded_by, storage_path')
      .eq('id', parsed.data.evidenceId)
      .eq('report_id', parsed.data.reportId)
      .maybeSingle(),
    supabase
      .from('site_reports')
      .select('id, submitted_by, status')
      .eq('id', parsed.data.reportId)
      .maybeSingle(),
  ]);

  if (!ev || !report) {
    return { ok: false, error: 'Proof item not found.' };
  }

  if (!isEditableReportStatus(report.status as string)) {
    return {
      ok: false,
      error: 'Proof attachments are locked while under review or after approval.',
    };
  }

  if (role !== 'CEO') {
    if (report.submitted_by !== actorId || ev.uploaded_by !== actorId) {
      return {
        ok: false,
        error: 'Only the submitting supervisor can remove proof before submission.',
      };
    }
  }

  const { data: deleted, error } = await supabase
    .from('site_report_evidence')
    .delete()
    .eq('id', parsed.data.evidenceId)
    .eq('report_id', parsed.data.reportId)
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
      .from(SITE_REPORT_EVIDENCE_BUCKET)
      .remove([deleted.storage_path as string]);
  }

  revalidateReportPaths(parsed.data.reportId);
  return { ok: true };
}