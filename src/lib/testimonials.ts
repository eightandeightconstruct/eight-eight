import { cacheLife, cacheTag } from 'next/cache';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicEnv, isSupabaseConfigured } from '@/lib/supabase/env';
import type { TestimonialItem } from '@/types/testimonials';

const COLUMNS =
  'id, client_name, client_role, company_name, location, quote, rating, project_slug, sort_order, is_published, is_featured, created_by, created_at, updated_at';

async function loadPublishedTestimonialsCached(limit: number): Promise<TestimonialItem[]> {
  'use cache';
  cacheTag('testimonials');

  let failed = false;
  let rows: TestimonialItem[] = [];

  try {
    const { url, publishableKey } = getSupabasePublicEnv();
    const supabase = createSupabaseClient(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    let query = supabase
      .from('testimonials')
      .select(COLUMNS)
      .eq('is_published', true)
      .order('is_featured', { ascending: false })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (limit > 0) {
      query = query.limit(limit);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      failed = true;
    } else {
      rows = data as TestimonialItem[];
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

export async function getPublishedTestimonials(options?: {
  limit?: number;
}): Promise<TestimonialItem[]> {
  if (!isSupabaseConfigured()) return [];
  const limit = options?.limit && options.limit > 0 ? options.limit : 0;
  return loadPublishedTestimonialsCached(limit);
}