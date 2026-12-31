import * as webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

type PushPayload = {
  title: string;
  body: string;
  url?: string | null;
  tag?: string;
  severity?: string;
};

type StoredSubscription = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

let vapidConfigured = false;

function configureVapid(): boolean {
  if (vapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:ops@eightandeight.com';

  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function safePortalUrl(raw?: string | null): string {
  if (!raw || !raw.startsWith('/portal') || raw.startsWith('//')) {
    return '/portal/notifications';
  }
  return raw;
}

export async function sendWebPushToUser(
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; removed: number; skipped?: string }> {
  if (!configureVapid()) {
    return { sent: 0, removed: 0, skipped: 'vapid_not_configured' };
  }
  const supabase = getServiceSupabase();
  if (!supabase) {
    return { sent: 0, removed: 0, skipped: 'service_role_missing' };
  }

  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', userId);

  if (error || !data || data.length === 0) {
    return { sent: 0, removed: 0 };
  }

  const message = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: safePortalUrl(payload.url),
    tag: payload.tag || 'eightandeight-alert',
    severity: payload.severity || 'info',
  });

  let sent = 0;
  let removed = 0;
  const expiredIds: string[] = [];

  await Promise.allSettled(
    (data as StoredSubscription[]).map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          message,
          { TTL: 86400, urgency: payload.severity === 'urgent' ? 'high' : 'normal' }
        );
        sent += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await supabase.from('push_subscriptions').delete().in('id', expiredIds);
    removed = expiredIds.length;
  }

  return { sent, removed };
}