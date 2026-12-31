import type { UserRole } from '@/types/roles';

export const WEBSITE_MEDIA_BUCKET = 'website-media';

export const WEBSITE_MEDIA_MAX_BYTES = 50 * 1024 * 1024; // 50 MB

export const WEBSITE_MEDIA_PLACEMENTS = [
  'hero',
  'gallery',
  'project',
  'service',
  'equipment',
  'team',
] as const;

export type WebsiteMediaPlacement = (typeof WEBSITE_MEDIA_PLACEMENTS)[number];
export type WebsiteMediaType = 'image' | 'video';

export const PLACEMENT_META: Record<
  WebsiteMediaPlacement,
  { label: string; hint: string }
> = {
  hero: {
    label: 'Hero Banner',
    hint: 'Full-width background photo or silent looping MP4/WebM on the main homepage.',
  },
  gallery: {
    label: 'Site Gallery',
    hint: 'Shows in the featured showcase strip right below the homepage hero.',
  },
  project: {
    label: 'Project Showcase',
    hint: 'Shows in the public Projects portfolio showcase and homepage gallery.',
  },
  service: {
    label: 'Services',
    hint: 'Construction & engineering work photos for service sections.',
  },
  equipment: {
    label: 'Equipment & Fleet',
    hint: 'Heavy plant and machinery visuals for homepage/projects showcase.',
  },
  team: {
    label: 'Team & Culture',
    hint: 'Site leadership, engineers, and safety briefing photography.',
  },
};

export interface WebsiteMediaItem {
  id: string;
  title: string;
  caption: string | null;
  alt_text: string | null;
  placement: WebsiteMediaPlacement;
  media_type: WebsiteMediaType;
  storage_path: string;
  public_url: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sort_order: number;
  is_published: boolean;
  is_featured: boolean;
  project_slug: string | null;
  uploaded_by: string | null;
  assigned_staff_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface MediaStaffOption {
  id: string;
  fullName: string;
  roleCode: UserRole;
  jobTitle: string | null;
}

export interface MediaAccessStaffRow {
  id: string;
  fullName: string;
  email: string;
  roleCode: Exclude<UserRole, 'CEO'>;
  jobTitle: string | null;
  accountStatus: string;
  hasAccess: boolean;
}