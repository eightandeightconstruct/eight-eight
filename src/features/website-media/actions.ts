'use server';

import { revalidatePath, updateTag } from 'next/cache';
import {
  AuthorizationError,
  requirePermission,
  requireRole,
} from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  createWebsiteMediaSchema,
  deleteWebsiteMediaSchema,
  toggleWebsiteMediaAccessSchema,
  toggleWebsiteMediaSchema,
  updateWebsiteMediaSchema,
} from '@/lib/validations/website-media';
import { WEBSITE_MEDIA_BUCKET, type WebsiteMediaItem } from '@/types/website-media';

export interface MediaActionResult<T = undefined> {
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

function revalidatePublicSite(projectSlug?: string | null) {
  updateTag('website-media');
  revalidatePath('/');
  revalidatePath('/projects');
  revalidatePath('/(website)/projects/[slug]', 'page');
  if (projectSlug) {
    revalidatePath(`/projects/${projectSlug}`);
  }
  revalidatePath('/services');
  revalidatePath('/team');
  revalidatePath('/about');
  revalidatePath('/portal/website-media');
  revalidatePath('/portal/public-projects');
}

function isSafeStoragePath(path: string, placement: string): boolean {
  if (!path.startsWith(`${placement}/`)) return false;
  if (path.includes('..') || path.includes('\\')) return false;
  return /^[a-z]+\/[a-zA-Z0-9._-]+$/.test(path);
}

export async function createWebsiteMediaRecordAction(
  rawInput: unknown
): Promise<MediaActionResult<WebsiteMediaItem>> {
  let actorId: string;
  try {
    const session = await requirePermission('website.manage_media');
    actorId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = createWebsiteMediaSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid media details.',
    };
  }

  const d = parsed.data;
  if (!isSafeStoragePath(d.storagePath, d.placement)) {
    return { ok: false, error: 'Invalid storage path.' };
  }

  const supabase = await createClient();
  const { data: publicUrlData } = supabase.storage
    .from(WEBSITE_MEDIA_BUCKET)
    .getPublicUrl(d.storagePath);

  const assignedStaffId = normalizeOptional(d.assignedStaffId) ?? actorId;
  const projectSlug = normalizeOptional(d.projectSlug);

  const { data, error } = await supabase
    .from('website_media')
    .insert({
      title: d.title,
      caption: normalizeOptional(d.caption),
      alt_text: normalizeOptional(d.altText) ?? d.title,
      placement: d.placement,
      media_type: d.mediaType,
      storage_path: d.storagePath,
      public_url: publicUrlData.publicUrl,
      file_name: d.fileName,
      mime_type: d.mimeType,
      size_bytes: d.sizeBytes,
      sort_order: d.sortOrder,
      is_published: d.isPublished,
      is_featured: d.isFeatured,
      project_slug: projectSlug,
      uploaded_by: actorId,
      assigned_staff_id: assignedStaffId,
    })
    .select('*')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not save media record.',
    };
  }

  revalidatePublicSite(projectSlug);
  return { ok: true, data: data as WebsiteMediaItem };
}

export async function updateWebsiteMediaAction(
  rawInput: unknown
): Promise<MediaActionResult<WebsiteMediaItem>> {
  try {
    await requirePermission('website.manage_media');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = updateWebsiteMediaSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid update payload.',
    };
  }

  const d = parsed.data;
  const projectSlug = normalizeOptional(d.projectSlug);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('website_media')
    .update({
      title: d.title,
      caption: normalizeOptional(d.caption),
      alt_text: normalizeOptional(d.altText) ?? d.title,
      placement: d.placement,
      sort_order: d.sortOrder,
      is_published: d.isPublished,
      is_featured: d.isFeatured,
      project_slug: projectSlug,
      assigned_staff_id: normalizeOptional(d.assignedStaffId),
    })
    .eq('id', d.id)
    .select('*')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not update media item.',
    };
  }

  revalidatePublicSite(projectSlug);
  return { ok: true, data: data as WebsiteMediaItem };
}

export async function toggleWebsiteMediaFieldAction(
  rawInput: unknown
): Promise<MediaActionResult<{ id: string; field: string; value: boolean }>> {
  try {
    await requirePermission('website.manage_media');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = toggleWebsiteMediaSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid toggle request.' };
  }

  const { id, field, value } = parsed.data;
  const patch =
    field === 'is_published' ? { is_published: value } : { is_featured: value };

  const supabase = await createClient();
  const { error } = await supabase.from('website_media').update(patch).eq('id', id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePublicSite();
  return { ok: true, data: { id, field, value } };
}

export async function deleteWebsiteMediaAction(
  rawInput: unknown
): Promise<MediaActionResult<{ id: string }>> {
  try {
    await requirePermission('website.manage_media');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteWebsiteMediaSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid media ID.' };
  }

  const supabase = await createClient();
  const { data: existing, error: findErr } = await supabase
    .from('website_media')
    .select('id, storage_path, project_slug')
    .eq('id', parsed.data.id)
    .maybeSingle();

  if (findErr || !existing) {
    return { ok: false, error: findErr?.message ?? 'Media item not found.' };
  }

  const { error: delErr } = await supabase
    .from('website_media')
    .delete()
    .eq('id', parsed.data.id);

  if (delErr) {
    return { ok: false, error: delErr.message };
  }

  const storagePath = String(existing.storage_path ?? '');
  if (storagePath) {
    await supabase.storage.from(WEBSITE_MEDIA_BUCKET).remove([storagePath]);
  }

  revalidatePublicSite(
    existing.project_slug ? String(existing.project_slug) : null
  );
  return { ok: true, data: { id: parsed.data.id } };
}

export async function toggleWebsiteMediaStaffAccessAction(
  rawInput: unknown
): Promise<MediaActionResult<{ targetUserId: string; granted: boolean }>> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = toggleWebsiteMediaAccessSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid access toggle request.',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('set_website_media_access', {
    p_target_user_id: parsed.data.targetUserId,
    p_granted: parsed.data.granted,
    p_reason: parsed.data.reason ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/portal/website-media');
  revalidatePath('/portal/public-projects');
  revalidatePath('/portal/settings/permissions');
  revalidatePath('/portal/dashboard');
  revalidatePath('/portal/audit-logs');

  return {
    ok: true,
    data: {
      targetUserId: parsed.data.targetUserId,
      granted: parsed.data.granted,
    },
  };
}