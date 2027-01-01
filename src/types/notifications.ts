export const NOTIFICATION_CATEGORIES = [
  'inquiry',
  'quotation',
  'field_report',
  'assignment',
  'expense',
  'finance',
  'website_media',
  'document',
  'equipment',
  'permission',
  'career',
  'video_call',
  'public_project',
  'testimonial',
  'system',
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export type NotificationSeverity = 'info' | 'success' | 'warning' | 'urgent';

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  inquiry: 'Inquiry',
  quotation: 'Quotation',
  field_report: 'Field Report',
  assignment: 'Assignment',
  expense: 'Expense',
  finance: 'Finance',
  website_media: 'Website Media',
  document: 'Document',
  equipment: 'Equipment',
  permission: 'Access',
  career: 'Careers',
  video_call: 'Video Call',
  public_project: 'Public Project',
  testimonial: 'Testimonial',
  system: 'System',
};

export interface NotificationItem {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  title: string;
  body: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  link_href: string | null;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export const NOTIFICATIONS_CHANGED_EVENT = 'eightandeight:notifications-changed';

export function isSafePortalLink(href: string | null | undefined): href is string {
  return Boolean(href && href.startsWith('/') && !href.startsWith('//'));
}