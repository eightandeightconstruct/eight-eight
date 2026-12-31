import { NextResponse } from 'next/server';
import { sendEmailNotificationToUser } from '@/lib/email-server';
import { createClient } from '@/lib/supabase/server';

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await sendEmailNotificationToUser(
    user.id,
    {
      title: 'Test Email Alert',
      body: 'Resend email notifications are connected and working alongside your in-app and Web Push alerts.',
      url: '/portal/notifications',
      category: 'system',
      severity: 'success',
      entityType: 'test_email',
    },
    { bypassFilters: true }
  );

  if (!result.sent) {
    if (result.skipped === 'resend_not_configured') {
      return NextResponse.json(
        { error: 'Set RESEND_API_KEY and RESEND_FROM_EMAIL in .env.local, then restart the server.' },
        { status: 400 }
      );
    }
    if (result.skipped === 'account_inactive') {
      return NextResponse.json({ error: 'Your account is not active.' }, { status: 403 });
    }
    return NextResponse.json(
      { error: result.error || result.skipped || 'Could not send test email.' },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    sentTo: result.sentTo,
    redirected: Boolean(result.redirected),
  });
}