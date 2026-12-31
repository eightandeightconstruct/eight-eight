export interface TestimonialItem {
  id: string;
  client_name: string;
  client_role: string | null;
  company_name: string | null;
  location: string | null;
  quote: string;
  rating: number;
  project_slug: string | null;
  sort_order: number;
  is_published: boolean;
  is_featured: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}