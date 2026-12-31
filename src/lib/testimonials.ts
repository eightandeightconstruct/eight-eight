import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicEnv, isSupabaseConfigured } from '@/lib/supabase/env';
import type { TestimonialItem } from '@/types/testimonials';

const COLUMNS =
  'id, client_name, client_role, company_name, location, quote, rating, project_slug, sort_order, is_published, is_featured, created_by, created_at, updated_at';

export async function getPublishedTestimonials(options?: {
  limit?: number;
}): Promise<TestimonialItem[]> {
  if (!isSupabaseConfigured()) return [];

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

    if (options?.limit && options.limit > 0) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      return [];
    }
    return data as TestimonialItem[];
  } catch {
    return [];
  }
}