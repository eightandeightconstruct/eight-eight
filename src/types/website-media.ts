import type { UserRole } from '@/types/roles';

export const WEBSITE_MEDIA_BUCKET = 'website-media';

export const WEBSITE_MEDIA_MAX_BYTES = 50 * 1024 * 1024; // 50 MB per file

export const WEBSITE_MEDIA_MAX_BATCH = 20;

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

export interface PlacementMetaInfo {
  label: string;
  hint: string;
  whereShown: string;
  recommendedCount: string;
  aspectRatio: string;
  examples: string[];
}

export const PLACEMENT_META: Record<WebsiteMediaPlacement, PlacementMetaInfo> = {
  hero: {
    label: 'Hero Banner',
    hint: 'Top Villa showcase photo or silent looping MP4/WebM on the main homepage.',
    whereShown: 'Homepage top showcase card (Villa tab)',
    recommendedCount: '1 active (keep 2–3 backups)',
    aspectRatio: '16:9 landscape',
    examples: [
      'Flagship finished villa or office exterior at golden hour',
      'Clean architectural drone fly-by clip (muted, under 15s)',
      'Modern concrete and glass facade nearing handover',
    ],
  },
  gallery: {
    label: 'Site Gallery',
    hint: 'Live construction progress photos displayed on the homepage and Projects gallery.',
    whereShown: 'Homepage "From site" & /projects gallery',
    recommendedCount: '6–20+ photos',
    aspectRatio: '16:10 or 4:3 landscape',
    examples: [
      'Foundation pouring and rebar cage inspection',
      'Slab formwork, curing, and blockwork progress',
      'Roofing truss install, plastering, and site walkthroughs',
    ],
  },
  project: {
    label: 'Project Showcase',
    hint: 'Link 8–20 photos to a specific project so they display together on that project page.',
    whereShown: 'Homepage, /projects & linked /projects/[slug]',
    recommendedCount: '8–20 photos per project',
    aspectRatio: '16:10 or 4:3 landscape',
    examples: [
      'Sequential stages: excavation → structure → facade → handover',
      'Finished interior spaces, kitchens, lobbies, and lighting',
      'Short site walkthrough videos linked to the active project',
    ],
  },
  service: {
    label: 'Services',
    hint: 'Construction and engineering discipline photos for service sections.',
    whereShown: '/services page (Service Showcase slot)',
    recommendedCount: '4–8 photos',
    aspectRatio: '16:10 landscape',
    examples: [
      'Architectural drawings, 3D renders, and structural detailing',
      'MEP routing: electrical conduits, plumbing, and HVAC ducts',
      'Turnkey interior finishing, tiling, ceilings, and landscaping',
    ],
  },
  equipment: {
    label: 'Equipment & Fleet',
    hint: 'Heavy plant, machinery, and logistics fleet visuals.',
    whereShown: 'Homepage & /projects filterable gallery',
    recommendedCount: '4–6 photos',
    aspectRatio: '16:10 landscape',
    examples: [
      'Excavators, concrete pumps, mixers, and cranes on site',
      'Scaffolding systems, steel props, and surveying gear',
      'Branded site vehicles and material delivery trucks',
    ],
  },
  team: {
    label: 'Team & Culture',
    hint: 'Site leadership, engineers, safety briefings, and handover moments.',
    whereShown: '/team & /about pages (Team Showcase slot)',
    recommendedCount: '4–8 photos',
    aspectRatio: '4:3 or 16:10 landscape',
    examples: [
      'Engineers reviewing blueprints wearing full PPE',
      'Morning toolbox talks and HSE safety briefings',
      'Key handover photos and team portraits on completed sites',
    ],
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