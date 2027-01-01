import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { sendEmailNotificationToUser } from '@/lib/email-server';
import { sendWebPushToUser } from '@/lib/push-server';

function secretsMatch(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

type WebhookRecord = {
  id?: string;
  recipient_id?: string;
  title?: string;
  body?: string;
  link_href?: string | null;
  category?: string;
  severity?: string;
  entity_type?: string | null;
  is_read?: boolean;
};

export async function POST(request: Request) {
  const secret = process.env.PUSH_WEBHOOK_SECRET?.trim();
  const provided = request.headers.get('x-push-secret');
  if (!secretsMatch(provided, secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const payload = (await request.json().catch(() => null)) as {
    type?: string;
    table?: string;
    record?: WebhookRecord;
  } | null;

  if (!payload || payload.type !== 'INSERT' || payload.table !== 'notifications' || !payload.record) {
    return NextResponse.json({ ok: true, skipped: 'ignored_event' });
  }

  const row = payload.record;
  if (!row.recipient_id || row.is_read) {
    return NextResponse.json({ ok: true, skipped: 'no_recipient_or_read' });
  }

  const title = row.title || 'Eight&Eight Alert';
  const body = row.body || 'You have a new portal notification.';
  const severity = row.severity || 'info';
  const category = row.category ?? null;

  const [pushSettled, emailSettled] = await Promise.allSettled([
    sendWebPushToUser(row.recipient_id, {
      title,
      body,
      url: row.link_href ?? null,
      tag: row.id || category || 'eightandeight-alert',
      severity,
      category,
    }),
    sendEmailNotificationToUser(row.recipient_id, {
      notificationId: row.id ?? null,
      title,
      body,
      url: row.link_href ?? null,
      category,
      severity,
      entityType: row.entity_type ?? null,
    }),
  ]);

  if (pushSettled.status === 'rejected') {
    console.error('[push/dispatch] Web Push threw:', pushSettled.reason);
  }
  if (emailSettled.status === 'rejected') {
    console.error('[push/dispatch] Email threw:', emailSettled.reason);
  }

  const push =
    pushSettled.status === 'fulfilled'
      ? pushSettled.value
      : { sent: 0, removed: 0, error: 'push_dispatch_failed' };

  const email =
    emailSettled.status === 'fulfilled'
      ? {
          sent: emailSettled.value.sent,
          ...(emailSettled.value.skipped ? { skipped: emailSettled.value.skipped } : {}),
          ...(emailSettled.value.error ? { error: emailSettled.value.error } : {}),
          ...(emailSettled.value.messageId ? { messageId: emailSettled.value.messageId } : {}),
        }
      : { sent: false, error: 'email_dispatch_failed' };

  if (email.error) {
    console.error('[push/dispatch] Email error:', email.error);
  }

  return NextResponse.json({ ok: true, push, email });
}