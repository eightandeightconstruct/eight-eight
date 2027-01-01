'use server';

import { revalidatePath, revalidateTag, updateTag } from 'next/cache';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  createPublicProjectSchema,
  deletePublicProjectSchema,
  togglePublicProjectSchema,
  updatePublicProjectSchema,
} from '@/lib/validations/public-projects';
import type { PublicProjectRow } from '@/types/public-projects';

export interface PublicProjectActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function opt(val?: string): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function revalidatePublicProjectViews(slug?: string) {
  revalidateTag('public-projects', 'max');
  updateTag('public-projects');
  revalidatePath('/');
  revalidatePath('/projects');
  if (slug) {
    revalidatePath(`/projects/${slug}`);
  }
  revalidatePath('/portal/public-projects');
  revalidatePath('/portal/website-media');
  revalidatePath('/portal/testimonials');
}

export async function createPublicProjectAction(
  rawInput: unknown
): Promise<PublicProjectActionResult<PublicProjectRow>> {
  try {
    await requireRole(['CEO', 'ADMIN']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  const parsed = createPublicProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid project details.',
    };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from('public_projects')
    .insert({
      slug: d.slug,
      title: d.title,
      location: d.location,
      category: d.category,
      client_label: opt(d.clientLabel),
      description: d.description,
      cover_image_url: opt(d.coverImageUrl),
      status: d.status,
      start_date: opt(d.startDate),
      completion_date: opt(d.completionDate),
      featured: d.featured,
      is_published: d.isPublished,
      sort_order: d.sortOrder,
      created_by: userRes.user?.id ?? null,
    })
    .select('*')
    .single();

  if (error || !data) {
    if (error?.code === '23505') {
      return { ok: false, error: 'A project with this URL slug already exists.' };
    }
    return { ok: false, error: error?.message ?? 'Could not create public project.' };
  }

  const row = data as PublicProjectRow;
  revalidatePublicProjectViews(row.slug);
  return { ok: true, data: row };
}

export async function updatePublicProjectAction(
  rawInput: unknown
): Promise<PublicProjectActionResult<PublicProjectRow>> {
  try {
    await requireRole(['CEO', 'ADMIN']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  const parsed = updatePublicProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid project update.',
    };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('public_projects')
    .update({
      title: d.title,
      location: d.location,
      category: d.category,
      client_label: opt(d.clientLabel),
      description: d.description,
      cover_image_url: opt(d.coverImageUrl),
      status: d.status,
      start_date: opt(d.startDate),
      completion_date: opt(d.completionDate),
      featured: d.featured,
      is_published: d.isPublished,
      sort_order: d.sortOrder,
    })
    .eq('id', d.id)
    .select('*')
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? 'Could not update project.' };
  }

  const row = data as PublicProjectRow;
  revalidatePublicProjectViews(row.slug);
  return { ok: true, data: row };
}

export async function togglePublicProjectFieldAction(
  rawInput: unknown
): Promise<PublicProjectActionResult<{ id: string; field: string; value: boolean }>> {
  try {
    await requireRole(['CEO', 'ADMIN']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  const parsed = togglePublicProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid toggle request.' };
  }

  const { id, field, value } = parsed.data;
  const patch = field === 'is_published' ? { is_published: value } : { featured: value };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('public_projects')
    .update(patch)
    .eq('id', id)
    .select('slug')
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePublicProjectViews(data?.slug);
  return { ok: true, data: { id, field, value } };
}

export async function deletePublicProjectAction(
  rawInput: unknown
): Promise<PublicProjectActionResult<{ id: string }>> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  const parsed = deletePublicProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid project ID.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('public_projects')
    .delete()
    .eq('id', parsed.data.id)
    .select('slug')
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePublicProjectViews(data?.slug);
  return { ok: true, data: { id: parsed.data.id } };
}