import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { PublicProject } from '@/config/company';
import { getSupabasePublicEnv, isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import type { PublicProjectRow } from '@/types/public-projects';

const COLUMNS =
  'id, slug, title, location, category, client_label, description, cover_image_url, status, start_date, completion_date, featured, is_published, sort_order, created_by, created_at, updated_at';

export function toPublicProject(
  row: PublicProjectRow,
  linkedImageUrls: string[] = []
): PublicProject {
  const photos: string[] = [];
  if (row.cover_image_url) {
    photos.push(row.cover_image_url);
  }
  for (const url of linkedImageUrls) {
    if (url && !photos.includes(url)) {
      photos.push(url);
    }
  }
  return {
    slug: row.slug,
    title: row.title,
    location: row.location,
    category: row.category,
    clientLabel: row.client_label ?? undefined,
    description: row.description,
    photoUrls: photos,
    status: row.status,
    startDate: row.start_date ?? undefined,
    completionDate: row.completion_date ?? undefined,
    featured: row.featured,
  };
}

export async function getPublishedPublicProjects(): Promise<PublicProjectRow[]> {
  if (!isSupabaseConfigured()) return [];

  try {
    const { url, publishableKey } = getSupabasePublicEnv();
    const supabase = createSupabaseClient(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data, error } = await supabase
      .from('public_projects')
      .select(COLUMNS)
      .eq('is_published', true)
      .order('featured', { ascending: false })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (error || !Array.isArray(data)) {
      return [];
    }
    return data as PublicProjectRow[];
  } catch {
    return [];
  }
}

export async function getPublishedPublicProjectBySlug(
  slug: string
): Promise<PublicProjectRow | null> {
  if (!isSupabaseConfigured() || !slug.trim()) return null;

  try {
    const { url, publishableKey } = getSupabasePublicEnv();
    const supabase = createSupabaseClient(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data, error } = await supabase
      .from('public_projects')
      .select(COLUMNS)
      .eq('slug', slug.trim())
      .eq('is_published', true)
      .maybeSingle();

    if (error || !data) return null;
    return data as PublicProjectRow;
  } catch {
    return null;
  }
}

export async function getAllPublicProjectsForPortal(): Promise<{
  items: PublicProjectRow[];
  setupRequired: boolean;
  setupError: string | null;
}> {
  if (!isSupabaseConfigured()) {
    return {
      items: [],
      setupRequired: true,
      setupError: 'Supabase is not configured.',
    };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('public_projects')
      .select(COLUMNS)
      .order('featured', { ascending: false })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (error) {
      return { items: [], setupRequired: true, setupError: error.message };
    }
    return {
      items: Array.isArray(data) ? (data as PublicProjectRow[]) : [],
      setupRequired: false,
      setupError: null,
    };
  } catch (err) {
    return {
      items: [],
      setupRequired: true,
      setupError: err instanceof Error ? err.message : 'Unable to load public projects.',
    };
  }
}