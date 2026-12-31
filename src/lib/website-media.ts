import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicEnv, isSupabaseConfigured } from '@/lib/supabase/env';
import type { WebsiteMediaItem, WebsiteMediaPlacement } from '@/types/website-media';

const COLUMNS =
  'id, title, caption, alt_text, placement, media_type, storage_path, public_url, file_name, mime_type, size_bytes, sort_order, is_published, is_featured, project_slug, uploaded_by, assigned_staff_id, created_at, updated_at';

export async function getPublishedWebsiteMedia(options?: {
  placements?: WebsiteMediaPlacement[];
  projectSlug?: string;
  limit?: number;
}): Promise<WebsiteMediaItem[]> {
  if (!isSupabaseConfigured()) return [];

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

    if (options?.placements && options.placements.length > 0) {
      query = query.in('placement', options.placements);
    }
    if (options?.projectSlug && options.projectSlug.trim().length > 0) {
      query = query.eq('project_slug', options.projectSlug.trim());
    }
    if (options?.limit && options.limit > 0) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      return [];
    }
    return data as WebsiteMediaItem[];
  } catch {
    return [];
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}