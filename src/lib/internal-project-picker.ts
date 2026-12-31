import { requireRole } from '@/lib/permissions/guards';
import {
  mapInternalStatusToPublic,
  slugifyProjectTitle,
} from '@/lib/public-projects-draft';
import { createClient } from '@/lib/supabase/server';
import type { InternalProjectOption } from '@/types/public-projects';

// Auto-detected safe columns from public.projects (budgets, client names, notes, staff NEVER selected)
const SAFE_COLS = 'id, name, project_code, site_location, status, start_date, created_at';
const COL_ID = 'id';
const COL_TITLE = 'name';
const COL_CODE: string | null = 'project_code';
const COL_LOCATION: string | null = 'site_location';
const COL_CATEGORY: string | null = null;
const COL_STATUS: string | null = 'status';
const COL_START_DATE: string | null = 'start_date';
const COL_ORDER = 'created_at';
const ORDER_ASC = false;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function strField(row: Record<string, unknown>, col: string | null): string {
  if (!col) return '';
  const val = row[col];
  return typeof val === 'string' ? val.trim() : '';
}

function dateField(row: Record<string, unknown>, col: string | null): string {
  const raw = strField(row, col);
  if (!raw) return '';
  const head = raw.slice(0, 10);
  return ISO_DATE_RE.test(head) ? head : '';
}

export interface InternalProjectPickerResult {
  options: InternalProjectOption[];
  error: string | null;
}

export async function getInternalProjectPickerOptions(): Promise<InternalProjectPickerResult> {
  // Defense in depth: only CEO and Admin may read internal project options for the picker.
  await requireRole(['CEO', 'ADMIN']);

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('projects')
      .select(SAFE_COLS)
      .order(COL_ORDER, { ascending: ORDER_ASC })
      .limit(100);

    if (error || !Array.isArray(data)) {
      return { options: [], error: error?.message ?? 'Could not load internal projects.' };
    }

    const options: InternalProjectOption[] = [];
    for (const raw of data) {
      const row = raw as unknown as Record<string, unknown>;
      const id = strField(row, COL_ID);
      const title = strField(row, COL_TITLE);
      if (!id || !title) continue;

      const rawStatus = strField(row, COL_STATUS);
      options.push({
        id,
        code: strField(row, COL_CODE),
        title,
        slug: slugifyProjectTitle(title),
        location: strField(row, COL_LOCATION),
        category: strField(row, COL_CATEGORY),
        status: mapInternalStatusToPublic(rawStatus),
        rawStatus,
        startDate: dateField(row, COL_START_DATE),
      });
    }

    return { options, error: null };
  } catch (err) {
    return {
      options: [],
      error: err instanceof Error ? err.message : 'Unable to load internal projects.',
    };
  }
}