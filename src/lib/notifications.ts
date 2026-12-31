import 'server-only';
import { createAdminClient, isAdminClientConfigured } from '@/lib/supabase/admin';
import type {
  NotificationCategory,
  NotificationSeverity,
} from '@/types/notifications';
import type { UserRole } from '@/types/roles';

export interface NotificationPayload {
  title: string;
  body: string;
  category?: NotificationCategory;
  severity?: NotificationSeverity;
  linkHref?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  actorId?: string | null;
}

function sanitizeLink(href?: string | null): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  return trimmed.slice(0, 300);
}

export async function notifyUsers(
  recipientIds: string[],
  payload: NotificationPayload
): Promise<{ ok: boolean; error?: string; count: number }> {
  const uniqueIds = Array.from(new Set(recipientIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { ok: true, count: 0 };

  if (!isAdminClientConfigured()) {
    return {
      ok: false,
      error: 'Admin client is not configured (missing SUPABASE_SECRET_KEY).',
      count: 0,
    };
  }

  const admin = createAdminClient();
  const rows = uniqueIds.map((recipientId) => ({
    recipient_id: recipientId,
    actor_id: payload.actorId ?? null,
    title: payload.title.trim().slice(0, 140),
    body: payload.body.trim().slice(0, 400),
    category: payload.category ?? 'system',
    severity: payload.severity ?? 'info',
    link_href: sanitizeLink(payload.linkHref),
    entity_type: payload.entityType ?? null,
    entity_id: payload.entityId ?? null,
  }));

  const { error } = await admin.from('notifications').insert(rows);
  if (error) {
    return { ok: false, error: error.message, count: 0 };
  }
  return { ok: true, count: rows.length };
}

export async function notifyRoles(
  roles: UserRole[],
  payload: NotificationPayload,
  options?: { excludeUserId?: string }
): Promise<{ ok: boolean; error?: string; count: number }> {
  if (roles.length === 0 || !isAdminClientConfigured()) {
    return { ok: false, error: 'Cannot resolve recipients.', count: 0 };
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('profiles')
    .select('id')
    .eq('account_status', 'active')
    .in('role_code', roles);

  if (error || !Array.isArray(data)) {
    return { ok: false, error: error?.message ?? 'Lookup failed.', count: 0 };
  }

  const recipientIds = data
    .map((row) => String(row.id))
    .filter((id) => !options?.excludeUserId || id !== options.excludeUserId);

  return notifyUsers(recipientIds, payload);
}