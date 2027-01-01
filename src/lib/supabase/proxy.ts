import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/env';

const PUBLIC_PORTAL_PATHS = new Set([
  '/portal/login',
  '/portal/forgot-password',
  '/portal/reset-password',
  '/portal/unauthorized',
]);

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const { pathname } = request.nextUrl;
  const isPortalRoute = pathname.startsWith('/portal');
  const isPublicPortalRoute = PUBLIC_PORTAL_PATHS.has(pathname);
  const isLoginRoute = pathname === '/portal/login';

  // Fail closed when Supabase env vars are missing or still placeholders
  if (!isSupabaseConfigured()) {
    if (isPortalRoute && !isPublicPortalRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/portal/login';
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  // Fast path: no Supabase cookie means zero reason to hit Supabase Auth
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'));

  if (!hasSupabaseCookie) {
    if (isPortalRoute && !isPublicPortalRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/portal/login';
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string;

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isPortalRoute && !isPublicPortalRoute && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/portal/login';
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Only redirect authenticated users off /portal/login (keep /portal/reset-password reachable!)
  if (isLoginRoute && user) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = '/portal/dashboard';
    dashboardUrl.search = '';
    return NextResponse.redirect(dashboardUrl);
  }

  return supabaseResponse;
}