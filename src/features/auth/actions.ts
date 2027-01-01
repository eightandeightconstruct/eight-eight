'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  sanitizePortalRedirect,
} from '@/lib/validations/auth';

export interface AuthActionResult {
  error?: string;
  message?: string;
}

function resolveBaseUrl(headerStore: Headers): string {
  const isProd = process.env.NODE_ENV === 'production';
  const envBaseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const isLocalEnvUrl = Boolean(
    envBaseUrl && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(envBaseUrl)
  );

  if (envBaseUrl && !(isProd && isLocalEnvUrl)) {
    return envBaseUrl.replace(/\/$/, '');
  }

  const forwardedHost = headerStore.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = headerStore.get('host')?.split(',')[0]?.trim();
  const rawHost = forwardedHost || host;
  const rawProto = headerStore.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const proto =
    rawProto === 'http' || rawProto === 'https'
      ? rawProto
      : isProd
        ? 'https'
        : 'http';

  if (rawHost && /^[a-z0-9.:-]+$/i.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }

  return 'http://localhost:3000';
}

export async function signInAction(
  rawValues: unknown,
  nextPath?: string | null
): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        'Supabase is not configured yet. Add real project credentials in .env.local before signing in.',
    };
  }

  const parsed = loginSchema.safeParse(rawValues);
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message ?? 'Invalid login credentials.';
    return { error: firstError };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { error: 'Invalid email or password.' };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('account_status')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileError) {
    await supabase.auth.signOut();
    return {
      error: `Could not verify staff profile (${profileError.code ?? 'error'}): ${profileError.message}`,
    };
  }

  if (!profile) {
    await supabase.auth.signOut();
    return {
      error:
        'Your login succeeded, but no staff profile exists yet. Ask the CEO to provision your profile.',
    };
  }

  if (profile.account_status !== 'active') {
    await supabase.auth.signOut();
    return {
      error:
        'Your account is suspended or inactive. Contact the CEO for access.',
    };
  }

  redirect(sanitizePortalRedirect(nextPath));
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect('/portal/login');
}

export async function requestPasswordResetAction(
  rawValues: unknown
): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return {
      error: 'Supabase is not configured yet. Add real credentials in .env.local.',
    };
  }

  const parsed = forgotPasswordSchema.safeParse(rawValues);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Enter a valid email address.',
    };
  }

  const headerStore = await headers();
  const baseUrl = resolveBaseUrl(headerStore);

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${baseUrl}/api/auth/callback?next=/portal/reset-password`,
  });

  if (error) {
    console.error('[auth/reset] resetPasswordForEmail failed:', error.message);
  }

  // Neutral response prevents account email enumeration
  return {
    message:
      'If an active staff account matches that email, a password reset link has been sent.',
  };
}

export async function updatePasswordAction(
  rawValues: unknown
): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    return { error: 'Supabase is not configured.' };
  }

  const parsed = resetPasswordSchema.safeParse(rawValues);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Invalid password input.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error:
        'Your recovery session has expired. Request a new password reset link.',
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return { error: error.message };
  }

  redirect('/portal/dashboard');
}