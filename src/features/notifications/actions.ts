'use server';

import { revalidatePath } from 'next/cache';
import { notifyUsers } from '@/lib/notifications';
import { AuthorizationError, requireAuth } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  deleteNotificationSchema,
  setNotificationReadSchema,
} from '@/lib/validations/notifications';

export interface NotificationActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function getAuthError(err: unknown): string {
  return err instanceof AuthorizationError ? err.message : 'Unauthorized.';
}

export async function setNotificationReadAction(
  rawInput: unknown
): Promise<NotificationActionResult<{ id: string; isRead: boolean }>> {
  let userId: string;
  try {
    const session = await requireAuth();
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = setNotificationReadSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid notification request.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('notifications')
    .update({
      is_read: parsed.data.isRead,
      read_at: parsed.data.isRead ? new Date().toISOString() : null,
    })
    .eq('id', parsed.data.id)
    .eq('recipient_id', userId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/portal/notifications');
  return { ok: true, data: { id: parsed.data.id, isRead: parsed.data.isRead } };
}

export async function markAllNotificationsReadAction(): Promise<
  NotificationActionResult
> {
  let userId: string;
  try {
    const session = await requireAuth();
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('notifications')
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq('recipient_id', userId)
    .eq('is_read', false);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/portal/notifications');
  return { ok: true };
}

export async function deleteNotificationAction(
  rawInput: unknown
): Promise<NotificationActionResult<{ id: string }>> {
  let userId: string;
  try {
    const session = await requireAuth();
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteNotificationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid notification ID.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('id', parsed.data.id)
    .eq('recipient_id', userId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/portal/notifications');
  return { ok: true, data: { id: parsed.data.id } };
}

export async function clearReadNotificationsAction(): Promise<
  NotificationActionResult
> {
  let userId: string;
  try {
    const session = await requireAuth();
    userId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('recipient_id', userId)
    .eq('is_read', true);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/portal/notifications');
  return { ok: true };
}

export async function sendSelfTestNotificationAction(): Promise<
  NotificationActionResult
> {
  let userId: string;
  let fullName: string;
  try {
    const session = await requireAuth();
    userId = session.userId;
    fullName = session.profile.full_name;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const result = await notifyUsers([userId], {
    actorId: userId,
    title: 'In-App Alerts Active',
    body: `Test notification delivered to ${fullName}. Bell badge and inbox sync are working properly.`,
    category: 'system',
    severity: 'success',
    linkHref: '/portal/notifications',
    entityType: 'system_test',
  });

  if (!result.ok) {
    return { ok: false, error: result.error ?? 'Could not send test alert.' };
  }

  revalidatePath('/portal/notifications');
  return { ok: true };
}