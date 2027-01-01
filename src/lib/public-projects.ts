import { cacheLife, cacheTag } from 'next/cache';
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

async function loadPublishedPublicProjectsCached(): Promise<PublicProjectRow[]> {
  'use cache';
  cacheTag('public-projects');

  let failed = false;
  let rows: PublicProjectRow[] = [];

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
      failed = true;
    } else {
      rows = data as PublicProjectRow[];
    }
  } catch {
    failed = true;
  }

  if (failed) {
    cacheLife({ stale: 30, revalidate: 10, expire: 60 });
  } else {
    cacheLife('hours');
  }
  return rows;
}

export async function getPublishedPublicProjects(): Promise<PublicProjectRow[]> {
  if (!isSupabaseConfigured()) return [];
  return loadPublishedPublicProjectsCached();
}

async function loadPublishedPublicProjectBySlugCached(
  slug: string
): Promise<PublicProjectRow | null> {
  'use cache';
  cacheTag('public-projects', `public-project:${slug}`);

  let failed = false;
  let row: PublicProjectRow | null = null;

  try {
    const { url, publishableKey } = getSupabasePublicEnv();
    const supabase = createSupabaseClient(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data, error } = await supabase
      .from('public_projects')
      .select(COLUMNS)
      .eq('slug', slug)
      .eq('is_published', true)
      .maybeSingle();

    if (error) {
      failed = true;
    } else {
      row = (data as PublicProjectRow | null) ?? null;
    }
  } catch {
    failed = true;
  }

  if (failed) {
    cacheLife({ stale: 30, revalidate: 10, expire: 60 });
  } else if (!row) {
    cacheLife('minutes');
  } else {
    cacheLife('hours');
  }
  return row;
}

export async function getPublishedPublicProjectBySlug(
  slug: string
): Promise<PublicProjectRow | null> {
  const normalized = slug.trim();
  if (!isSupabaseConfigured() || !normalized) return null;
  return loadPublishedPublicProjectBySlugCached(normalized);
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