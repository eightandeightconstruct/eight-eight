import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import { sanitizePortalRedirect } from '@/lib/validations/auth';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  'recovery',
  'invite',
  'signup',
  'email',
  'email_change',
  'magiclink',
]);

function buildRedirectUrl(request: Request, path: string): string {
  const { origin } = new URL(request.url);
  const isLocal = process.env.NODE_ENV === 'development';
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';

  if (!isLocal && forwardedHost && /^[a-z0-9.:-]+$/i.test(forwardedHost)) {
    return `${forwardedProto}://${forwardedHost}${path}`;
  }

  return `${origin}${path}`;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const rawType = searchParams.get('type');
  const next = sanitizePortalRedirect(searchParams.get('next'));

  if (!isSupabaseConfigured()) {
    console.error('[auth/callback] Supabase env vars missing');
    return NextResponse.redirect(
      buildRedirectUrl(request, '/portal/login?error=auth_callback_failed')
    );
  }

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(buildRedirectUrl(request, next));
    }
    console.error('[auth/callback] exchangeCodeForSession failed:', error.message);
  } else if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: rawType as EmailOtpType,
    });
    if (!error) {
      return NextResponse.redirect(buildRedirectUrl(request, next));
    }
    console.error('[auth/callback] verifyOtp failed:', error.message);
  } else {
    console.error('[auth/callback] Missing code or valid token_hash/type');
  }

  return NextResponse.redirect(
    buildRedirectUrl(request, '/portal/login?error=auth_callback_failed')
  );
}