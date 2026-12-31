import type { PublicProjectStatus } from '@/config/company';

export interface PublicProjectDraft {
  title: string;
  slug: string;
  location: string;
  category: string;
  status: PublicProjectStatus;
  startDate: string;
}

type SearchParamsMap = Record<string, string | string[] | undefined>;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function slugifyProjectTitle(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function mapInternalStatusToPublic(raw?: string | null): PublicProjectStatus {
  const normalized = (raw ?? '').trim().toLowerCase();
  if (normalized === 'completed' || normalized === 'done' || normalized === 'handover') {
    return 'Completed';
  }
  if (normalized === 'planning' || normalized === 'planned' || normalized === 'draft') {
    return 'Planning';
  }
  if (
    normalized === 'on hold' ||
    normalized === 'on_hold' ||
    normalized === 'on-hold' ||
    normalized === 'paused' ||
    normalized === 'suspended'
  ) {
    return 'Suspended';
  }
  return 'Ongoing';
}

function firstParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return (val[0] ?? '').trim();
  return (val ?? '').trim();
}

function normalizeDate(raw: string): string {
  if (!raw) return '';
  const head = raw.slice(0, 10);
  return ISO_DATE_RE.test(head) ? head : '';
}

export function buildPublicPortfolioPrefillHref(input: {
  title: string;
  location?: string | null;
  category?: string | null;
  status?: string | null;
  startDate?: string | null;
}): string {
  const params = new URLSearchParams();
  const title = input.title.trim().slice(0, 160);
  if (title) params.set('title', title);

  const location = (input.location ?? '').trim().slice(0, 160);
  if (location) params.set('location', location);

  const category = (input.category ?? '').trim().slice(0, 80);
  if (category) params.set('category', category);

  if (input.status) {
    params.set('status', mapInternalStatusToPublic(input.status));
  }

  const startDate = normalizeDate((input.startDate ?? '').trim());
  if (startDate) params.set('startDate', startDate);

  const qs = params.toString();
  return qs ? `/portal/public-projects?${qs}` : '/portal/public-projects';
}

// Strict allowlist parser: budgets, private client names, notes, and unknown params are dropped.
export function parsePublicProjectDraft(
  searchParams: SearchParamsMap
): PublicProjectDraft | null {
  const title = firstParam(searchParams.title).slice(0, 160);
  if (!title) return null;

  const location = firstParam(searchParams.location).slice(0, 160);
  const category = firstParam(searchParams.category).slice(0, 80);
  const status = mapInternalStatusToPublic(firstParam(searchParams.status));
  const startDate = normalizeDate(firstParam(searchParams.startDate));

  return {
    title,
    slug: slugifyProjectTitle(title),
    location,
    category,
    status,
    startDate,
  };
}