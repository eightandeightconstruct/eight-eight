import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import { sanitizePortalRedirect } from '@/lib/validations/auth';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = sanitizePortalRedirect(searchParams.get('next'));

  if (!code || !isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/portal/login?error=auth_callback_failed`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/portal/login?error=auth_callback_failed`);
  }

  return NextResponse.redirect(`${origin}${next}`);
}