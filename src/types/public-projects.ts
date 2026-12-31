import type { PublicProjectStatus } from '@/config/company';

export interface PublicProjectRow {
  id: string;
  slug: string;
  title: string;
  location: string;
  category: string;
  client_label: string | null;
  description: string;
  cover_image_url: string | null;
  status: PublicProjectStatus;
  start_date: string | null;
  completion_date: string | null;
  featured: boolean;
  is_published: boolean;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface InternalProjectOption {
  id: string;
  code: string;
  title: string;
  slug: string;
  location: string;
  category: string;
  status: PublicProjectStatus;
  rawStatus: string;
  startDate: string;
}

export const PUBLIC_PROJECT_STATUSES: readonly PublicProjectStatus[] = [
  'Planning',
  'Ongoing',
  'Completed',
  'Suspended',
] as const;

export const PUBLIC_PROJECT_CATEGORIES: readonly string[] = [
  'General Building Construction',
  'Residential Build',
  'Commercial Build',
  'Civil Engineering',
  'Road Construction',
  'Renovation & Remodelling',
  'Interior & Exterior Finishing',
  'Infrastructure Development',
  'Electrical & Plumbing (MEP)',
  'Structural Engineering',
  'Property Development',
] as const;