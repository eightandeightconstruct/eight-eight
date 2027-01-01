import { cacheLife, cacheTag } from 'next/cache';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicEnv, isSupabaseConfigured } from '@/lib/supabase/env';
import type { WebsiteMediaItem, WebsiteMediaPlacement } from '@/types/website-media';

const COLUMNS =
  'id, title, caption, alt_text, placement, media_type, storage_path, public_url, file_name, mime_type, size_bytes, sort_order, is_published, is_featured, project_slug, uploaded_by, assigned_staff_id, created_at, updated_at';

async function loadPublishedWebsiteMediaCached(
  placementsKey: string,
  projectSlug: string,
  limit: number
): Promise<WebsiteMediaItem[]> {
  'use cache';
  if (projectSlug) {
    cacheTag('website-media', `website-media:${projectSlug}`);
  } else {
    cacheTag('website-media');
  }

  let failed = false;
  let rows: WebsiteMediaItem[] = [];

  try {
    const { url, publishableKey } = getSupabasePublicEnv();
    const supabase = createSupabaseClient(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    let query = supabase
      .from('website_media')
      .select(COLUMNS)
      .eq('is_published', true)
      .order('is_featured', { ascending: false })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (placementsKey) {
      const placements = placementsKey.split(',') as WebsiteMediaPlacement[];
      query = query.in('placement', placements);
    }
    if (projectSlug) {
      query = query.eq('project_slug', projectSlug);
    }
    if (limit > 0) {
      query = query.limit(limit);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      failed = true;
    } else {
      rows = data as WebsiteMediaItem[];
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

export async function getPublishedWebsiteMedia(options?: {
  placements?: WebsiteMediaPlacement[];
  projectSlug?: string;
  limit?: number;
}): Promise<WebsiteMediaItem[]> {
  if (!isSupabaseConfigured()) return [];

  const placementsKey =
    options?.placements && options.placements.length > 0
      ? [...options.placements].sort().join(',')
      : '';
  const projectSlug = options?.projectSlug?.trim() ?? '';
  const limit = options?.limit && options.limit > 0 ? options.limit : 0;

  return loadPublishedWebsiteMediaCached(placementsKey, projectSlug, limit);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}