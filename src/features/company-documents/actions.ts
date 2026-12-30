'use server';

import { revalidatePath } from 'next/cache';
import {
  AuthorizationError,
  hasPermission,
  requireAuth,
  type ActiveSession,
} from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  createCompanyDocumentSchema,
  documentIdSchema,
  parseTagsInput,
  registerDocumentVersionSchema,
  setDocumentStatusSchema,
  signedUrlSchema,
  updateCompanyDocumentSchema,
  type CreateCompanyDocumentInput,
  type RegisterDocumentVersionInput,
  type UpdateCompanyDocumentInput,
} from '@/lib/validations/company-documents';
import type {
  CompanyDocumentHistoryView,
  CompanyDocumentVersionView,
} from '@/types/company-documents';

export interface DocActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

function nullIfEmpty(val?: string | null): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractError(err: unknown, fallback: string): string {
  if (err instanceof AuthorizationError) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim().length > 0) return msg;
  }
  return fallback;
}

async function requireDocManageSession(): Promise<ActiveSession> {
  const session = await requireAuth();
  const isCeo = session.profile.role_code === 'CEO';
  const canAdmin =
    session.profile.role_code === 'ADMIN' && hasPermission(session, 'documents.manage');
  if (!isCeo && !canAdmin) {
    throw new AuthorizationError('Permission denied: documents.manage required.', 403);
  }
  return session;
}

function revalidateDocs(): void {
  revalidatePath('/portal/documents');
}

export async function createCompanyDocumentAction(
  input: CreateCompanyDocumentInput
): Promise<DocActionResult<{ id: string; docCode: string }>> {
  try {
    const session = await requireDocManageSession();
    const parsed = createCompanyDocumentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid document details.',
      };
    }

    const d = parsed.data;
    if (d.visibility === 'ceo_only' && session.profile.role_code !== 'CEO') {
      return { ok: false, error: 'Only the CEO can create CEO-Only documents.' };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('company_documents')
      .insert({
        doc_code: '',
        title: d.title,
        category: d.category,
        visibility: d.visibility,
        description: nullIfEmpty(d.description),
        document_number: nullIfEmpty(d.documentNumber),
        issuer: nullIfEmpty(d.issuer),
        issue_date: nullIfEmpty(d.issueDate),
        expiry_date: nullIfEmpty(d.expiryDate),
        tags: parseTagsInput(d.tagsText),
        project_id: nullIfEmpty(d.projectId),
        equipment_id: nullIfEmpty(d.equipmentId),
        assignment_id: nullIfEmpty(d.assignmentId),
        department_id: nullIfEmpty(d.departmentId),
        created_by: session.userId,
        updated_by: session.userId,
      })
      .select('id, doc_code')
      .single();

    if (error || !data) {
      return {
        ok: false,
        error: error?.message ?? 'Could not create document record.',
      };
    }

    revalidateDocs();
    return { ok: true, data: { id: data.id, docCode: data.doc_code } };
  } catch (err) {
    return { ok: false, error: extractError(err, 'Could not create document.') };
  }
}

export async function cleanupEmptyCompanyDocumentAction(
  documentId: string
): Promise<DocActionResult> {
  try {
    const session = await requireDocManageSession();
    const parsed = documentIdSchema.safeParse({ documentId });
    if (!parsed.success) return { ok: false, error: 'Invalid document ID.' };

    const supabase = await createClient();
    let query = supabase
      .from('company_documents')
      .delete()
      .eq('id', parsed.data.documentId)
      .eq('current_version', 0);

    if (session.profile.role_code !== 'CEO') {
      query = query.eq('created_by', session.userId);
    }

    const { error } = await query;
    if (error) return { ok: false, error: error.message };
    revalidateDocs();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: extractError(err, 'Cleanup failed.') };
  }
}

export async function registerCompanyDocumentVersionAction(
  input: RegisterDocumentVersionInput
): Promise<DocActionResult<{ versionNumber: number; docCode: string }>> {
  try {
    await requireDocManageSession();
    const parsed = registerDocumentVersionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid version upload payload.',
      };
    }

    const d = parsed.data;
    const expectedPrefix = `docs/${d.documentId}/`;
    if (
      !d.storagePath.startsWith(expectedPrefix) ||
      d.storagePath.includes('..') ||
      d.storagePath.includes('\\')
    ) {
      return { ok: false, error: 'Invalid storage path.' };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('register_company_document_version', {
      p_document_id: d.documentId,
      p_storage_path: d.storagePath,
      p_file_name: d.fileName,
      p_mime_type: d.mimeType,
      p_file_size_bytes: d.fileSizeBytes,
      p_change_note: nullIfEmpty(d.changeNote),
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    const res = data as { version_number?: number; doc_code?: string } | null;
    revalidateDocs();
    return {
      ok: true,
      data: {
        versionNumber: Number(res?.version_number ?? 1),
        docCode: res?.doc_code ?? 'DOC',
      },
    };
  } catch (err) {
    return { ok: false, error: extractError(err, 'Could not register document version.') };
  }
}

export async function updateCompanyDocumentAction(
  input: UpdateCompanyDocumentInput
): Promise<DocActionResult> {
  try {
    const session = await requireDocManageSession();
    const parsed = updateCompanyDocumentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid metadata update.',
      };
    }

    const d = parsed.data;
    const isCeo = session.profile.role_code === 'CEO';
    const supabase = await createClient();

    const { data: existing, error: readErr } = await supabase
      .from('company_documents')
      .select('id, visibility')
      .eq('id', d.documentId)
      .maybeSingle();

    if (readErr || !existing) {
      return { ok: false, error: 'Document not found or access denied.' };
    }
    if (!isCeo && (existing.visibility === 'ceo_only' || d.visibility === 'ceo_only')) {
      return { ok: false, error: 'Only the CEO can modify CEO-Only visibility.' };
    }

    const { error } = await supabase
      .from('company_documents')
      .update({
        title: d.title,
        category: d.category,
        visibility: d.visibility,
        description: nullIfEmpty(d.description),
        document_number: nullIfEmpty(d.documentNumber),
        issuer: nullIfEmpty(d.issuer),
        issue_date: nullIfEmpty(d.issueDate),
        expiry_date: nullIfEmpty(d.expiryDate),
        tags: parseTagsInput(d.tagsText),
        project_id: nullIfEmpty(d.projectId),
        equipment_id: nullIfEmpty(d.equipmentId),
        assignment_id: nullIfEmpty(d.assignmentId),
        department_id: nullIfEmpty(d.departmentId),
        updated_by: session.userId,
      })
      .eq('id', d.documentId);

    if (error) return { ok: false, error: error.message };
    revalidateDocs();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: extractError(err, 'Could not update document.') };
  }
}

export async function setCompanyDocumentStatusAction(
  documentId: string,
  status: 'active' | 'archived'
): Promise<DocActionResult> {
  try {
    const session = await requireDocManageSession();
    const parsed = setDocumentStatusSchema.safeParse({ documentId, status });
    if (!parsed.success) return { ok: false, error: 'Invalid status update.' };

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from('company_documents')
      .select('id, visibility')
      .eq('id', parsed.data.documentId)
      .maybeSingle();

    if (!existing) return { ok: false, error: 'Document not found.' };
    if (session.profile.role_code !== 'CEO' && existing.visibility === 'ceo_only') {
      return { ok: false, error: 'Only the CEO can update CEO-Only documents.' };
    }

    const { error } = await supabase
      .from('company_documents')
      .update({
        status: parsed.data.status,
        archived_at: parsed.data.status === 'archived' ? new Date().toISOString() : null,
        archived_by: parsed.data.status === 'archived' ? session.userId : null,
        updated_by: session.userId,
      })
      .eq('id', parsed.data.documentId);

    if (error) return { ok: false, error: error.message };
    revalidateDocs();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: extractError(err, 'Could not change document status.') };
  }
}

export async function deleteCompanyDocumentAction(
  documentId: string
): Promise<DocActionResult> {
  try {
    const session = await requireAuth();
    if (session.profile.role_code !== 'CEO') {
      return { ok: false, error: 'Only the CEO can permanently delete documents.' };
    }
    const parsed = documentIdSchema.safeParse({ documentId });
    if (!parsed.success) return { ok: false, error: 'Invalid document ID.' };

    const supabase = await createClient();
    const { data: versions } = await supabase
      .from('company_document_versions')
      .select('storage_path')
      .eq('document_id', parsed.data.documentId);

    const paths = (versions ?? [])
      .map((v) => v.storage_path)
      .filter((p): p is string => typeof p === 'string' && p.length > 0);

    if (paths.length > 0) {
      await supabase.storage.from('company-documents').remove(paths);
    }

    const { error } = await supabase
      .from('company_documents')
      .delete()
      .eq('id', parsed.data.documentId);

    if (error) return { ok: false, error: error.message };
    revalidateDocs();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: extractError(err, 'Could not delete document.') };
  }
}

export async function getCompanyDocumentDetailsAction(
  documentId: string
): Promise<
  DocActionResult<{
    versions: CompanyDocumentVersionView[];
    history: CompanyDocumentHistoryView[];
  }>
> {
  try {
    await requireAuth();
    const parsed = documentIdSchema.safeParse({ documentId });
    if (!parsed.success) return { ok: false, error: 'Invalid document ID.' };

    const supabase = await createClient();
    const [versionsRes, historyRes] = await Promise.all([
      supabase
        .from('company_document_versions')
        .select('*')
        .eq('document_id', parsed.data.documentId)
        .order('version_number', { ascending: false }),
      supabase
        .from('company_document_history')
        .select('*')
        .eq('document_id', parsed.data.documentId)
        .order('created_at', { ascending: false })
        .limit(80),
    ]);

    if (versionsRes.error) return { ok: false, error: versionsRes.error.message };
    if (historyRes.error) return { ok: false, error: historyRes.error.message };

    const profileIds = new Set<string>();
    for (const v of versionsRes.data ?? []) {
      if (v.uploaded_by) profileIds.add(v.uploaded_by);
    }
    for (const h of historyRes.data ?? []) {
      if (h.actor_id) profileIds.add(h.actor_id);
    }

    const nameMap = new Map<string, string>();
    if (profileIds.size > 0) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', Array.from(profileIds));
      for (const p of profs ?? []) {
        nameMap.set(p.id, p.full_name);
      }
    }

    const versions: CompanyDocumentVersionView[] = (versionsRes.data ?? []).map((v) => ({
      id: v.id,
      document_id: v.document_id,
      version_number: v.version_number,
      storage_path: v.storage_path,
      file_name: v.file_name,
      mime_type: v.mime_type,
      file_size_bytes: Number(v.file_size_bytes),
      change_note: v.change_note,
      uploaded_by: v.uploaded_by,
      uploadedByName: v.uploaded_by ? (nameMap.get(v.uploaded_by) ?? null) : null,
      uploaded_at: v.uploaded_at,
    }));

    const history: CompanyDocumentHistoryView[] = (historyRes.data ?? []).map((h) => ({
      id: h.id,
      document_id: h.document_id,
      action: h.action,
      summary: h.summary,
      actor_role: h.actor_role,
      actorName: h.actor_id ? (nameMap.get(h.actor_id) ?? null) : null,
      created_at: h.created_at,
    }));

    return { ok: true, data: { versions, history } };
  } catch (err) {
    return { ok: false, error: extractError(err, 'Could not load document details.') };
  }
}

export async function getCompanyDocumentSignedUrlAction(input: {
  documentId: string;
  versionId?: string;
  download?: boolean;
}): Promise<DocActionResult<{ url: string; fileName: string }>> {
  try {
    await requireAuth();
    const parsed = signedUrlSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: 'Invalid file request.' };

    const supabase = await createClient();
    let storagePath: string | null = null;
    let fileName: string | null = null;

    if (parsed.data.versionId) {
      const { data: ver, error } = await supabase
        .from('company_document_versions')
        .select('storage_path, file_name')
        .eq('id', parsed.data.versionId)
        .eq('document_id', parsed.data.documentId)
        .maybeSingle();
      if (error || !ver) return { ok: false, error: 'File version not found.' };
      storagePath = ver.storage_path;
      fileName = ver.file_name;
    } else {
      const { data: doc, error } = await supabase
        .from('company_documents')
        .select('current_storage_path, current_file_name')
        .eq('id', parsed.data.documentId)
        .maybeSingle();
      if (error || !doc) return { ok: false, error: 'Document not found or access denied.' };
      storagePath = doc.current_storage_path;
      fileName = doc.current_file_name;
    }

    if (!storagePath || !fileName) {
      return { ok: false, error: 'No file attached to this document yet.' };
    }

    const { data: signed, error: signErr } = await supabase.storage
      .from('company-documents')
      .createSignedUrl(
        storagePath,
        120,
        parsed.data.download ? { download: fileName } : undefined
      );

    if (signErr || !signed?.signedUrl) {
      return { ok: false, error: signErr?.message ?? 'Could not generate secure link.' };
    }

    return { ok: true, data: { url: signed.signedUrl, fileName } };
  } catch (err) {
    return { ok: false, error: extractError(err, 'Could not open document file.') };
  }
}