import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Auth callback performs its own session exchange — avoid redundant refresh
  if (pathname === '/api/auth/callback') {
    return NextResponse.next();
  }

  const isPortalRoute = pathname.startsWith('/portal');
  const isApiRoute = pathname.startsWith('/api/');
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'));

  // Public pages (even for signed-in staff) and anonymous API posts skip auth checks
  if (!isPortalRoute && !(isApiRoute && hasSupabaseCookie)) {
    return NextResponse.next();
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|sw\\.js|robots\\.txt|sitemap\\.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|ttf|otf|mp4|webm|pdf|txt|xml|json|html)$).*)',
  ],
};