'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { AuthorizationError, requireRole } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  createTestimonialSchema,
  deleteTestimonialSchema,
  toggleTestimonialSchema,
  updateTestimonialSchema,
} from '@/lib/validations/testimonials';
import type { TestimonialItem } from '@/types/testimonials';

export interface TestimonialActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function normalizeOptional(value?: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function revalidateSites() {
  updateTag('testimonials');
  revalidatePath('/');
  revalidatePath('/about');
  revalidatePath('/portal/testimonials');
}

export async function createTestimonialAction(
  rawInput: unknown
): Promise<TestimonialActionResult<TestimonialItem>> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  const parsed = createTestimonialSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid testimonial details.',
    };
  }

  const supabase = await createClient();
  const { data: userRes } = await supabase.auth.getUser();
  const d = parsed.data;

  const { data, error } = await supabase
    .from('testimonials')
    .insert({
      client_name: d.clientName,
      client_role: normalizeOptional(d.clientRole),
      company_name: normalizeOptional(d.companyName),
      location: normalizeOptional(d.location),
      quote: d.quote,
      rating: d.rating,
      project_slug: normalizeOptional(d.projectSlug),
      sort_order: d.sortOrder,
      is_published: d.isPublished,
      is_featured: d.isFeatured,
      created_by: userRes.user?.id ?? null,
    })
    .select('*')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not save testimonial.',
    };
  }

  revalidateSites();
  return { ok: true, data: data as TestimonialItem };
}

export async function updateTestimonialAction(
  rawInput: unknown
): Promise<TestimonialActionResult<TestimonialItem>> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  const parsed = updateTestimonialSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid update details.',
    };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('testimonials')
    .update({
      client_name: d.clientName,
      client_role: normalizeOptional(d.clientRole),
      company_name: normalizeOptional(d.companyName),
      location: normalizeOptional(d.location),
      quote: d.quote,
      rating: d.rating,
      project_slug: normalizeOptional(d.projectSlug),
      sort_order: d.sortOrder,
      is_published: d.isPublished,
      is_featured: d.isFeatured,
    })
    .eq('id', d.id)
    .select('*')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not update testimonial.',
    };
  }

  revalidateSites();
  return { ok: true, data: data as TestimonialItem };
}

export async function toggleTestimonialFieldAction(
  rawInput: unknown
): Promise<TestimonialActionResult<{ id: string; field: string; value: boolean }>> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  const parsed = toggleTestimonialSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid toggle request.' };
  }

  const { id, field, value } = parsed.data;
  const patch =
    field === 'is_published' ? { is_published: value } : { is_featured: value };

  const supabase = await createClient();
  const { error } = await supabase.from('testimonials').update(patch).eq('id', id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateSites();
  return { ok: true, data: { id, field, value } };
}

export async function deleteTestimonialAction(
  rawInput: unknown
): Promise<TestimonialActionResult<{ id: string }>> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }

  const parsed = deleteTestimonialSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid testimonial ID.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('testimonials')
    .delete()
    .eq('id', parsed.data.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateSites();
  return { ok: true, data: { id: parsed.data.id } };
}