import { connection } from 'next/server';
import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import {
  buildEmptyPermissionMap,
  type PermissionKey,
} from '@/lib/permissions/catalog';
import type { ProfileRow } from '@/types/database';
import type { UserRole } from '@/types/roles';

export class AuthorizationError extends Error {
  readonly status: 401 | 403;

  constructor(message: string, status: 401 | 403) {
    super(message);
    this.name = 'AuthorizationError';
    this.status = status;
  }
}

export type SessionContext =
  | { status: 'unconfigured' }
  | { status: 'unauthenticated' }
  | { status: 'missing_profile'; userId: string; email: string }
  | { status: 'suspended'; profile: ProfileRow }
  | {
      status: 'authenticated';
      userId: string;
      profile: ProfileRow;
      permissions: Record<PermissionKey, boolean>;
    };

export type ActiveSession = Extract<SessionContext, { status: 'authenticated' }>;

/**
 * Request-scoped (not cross-request cached) session + fresh permissions loader.
 * Permission changes take effect immediately on the next request.
 */
export const getSessionContext = cache(async (): Promise<SessionContext> => {
  if (!isSupabaseConfigured()) {
    return { status: 'unconfigured' };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { status: 'unauthenticated' };
  }

  const { data: profileData, error: profileError } = await supabase
    .from('profiles')
    .select(
      'id, email, full_name, phone, job_title, role_code, department_id, account_status, avatar_path, created_at, updated_at'
    )
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profileData) {
    return {
      status: 'missing_profile',
      userId: user.id,
      email: user.email ?? '',
    };
  }

  const profile = profileData as ProfileRow;

  if (profile.account_status !== 'active') {
    return { status: 'suspended', profile };
  }

  if (profile.role_code === 'CEO') {
    return {
      status: 'authenticated',
      userId: user.id,
      profile,
      permissions: buildEmptyPermissionMap(true),
    };
  }

  if (profile.role_code === 'SITE_SUPERVISOR') {
    const permissions = buildEmptyPermissionMap(false);
    const { data: overrides } = await supabase
      .from('user_permissions')
      .select('permission_key, granted')
      .eq('user_id', user.id)
      .eq('permission_key', 'website.manage_media');

    if (overrides) {
      for (const row of overrides) {
        if (row.permission_key === 'website.manage_media') {
          permissions['website.manage_media'] = Boolean(row.granted);
        }
      }
    }

    return {
      status: 'authenticated',
      userId: user.id,
      profile,
      permissions,
    };
  }

  // ADMIN: merge role_permissions baseline (false) with explicit user_permissions overrides
  const permissions = buildEmptyPermissionMap(false);
  const { data: overrides } = await supabase
    .from('user_permissions')
    .select('permission_key, granted')
    .eq('user_id', user.id);

  if (overrides) {
    for (const row of overrides) {
      const key = row.permission_key as PermissionKey;
      if (key in permissions) {
        permissions[key] = Boolean(row.granted);
      }
    }
  }

  return {
    status: 'authenticated',
    userId: user.id,
    profile,
    permissions,
  };
});

export function hasPermission(
  session: ActiveSession,
  permission: PermissionKey
): boolean {
  if (session.profile.role_code === 'CEO') return true;
  if (session.profile.role_code === 'SITE_SUPERVISOR') {
    return (
      permission === 'website.manage_media' &&
      Boolean(session.permissions[permission])
    );
  }
  return Boolean(session.permissions[permission]);
}

export async function requireAuth(): Promise<ActiveSession> {
  const ctx = await getSessionContext();
  if (ctx.status === 'unconfigured' || ctx.status === 'unauthenticated') {
    throw new AuthorizationError('Authentication required.', 401);
  }
  if (ctx.status === 'missing_profile') {
    throw new AuthorizationError('Staff profile is not configured.', 403);
  }
  if (ctx.status === 'suspended') {
    throw new AuthorizationError('Account is suspended or inactive.', 403);
  }
  return ctx;
}

export async function requireRole(
  allowedRoles: readonly UserRole[]
): Promise<ActiveSession> {
  const session = await requireAuth();
  if (!allowedRoles.includes(session.profile.role_code)) {
    throw new AuthorizationError('You do not have permission for this action.', 403);
  }
  return session;
}

export async function requirePermission(
  permission: PermissionKey
): Promise<ActiveSession> {
  const session = await requireAuth();
  if (!hasPermission(session, permission)) {
    throw new AuthorizationError(`Missing required permission: ${permission}`, 403);
  }
  return session;
}

export async function requireRoleForPage(
  allowedRoles: readonly UserRole[]
): Promise<ActiveSession> {
  await connection();
  const ctx = await getSessionContext();
  if (ctx.status === 'unconfigured' || ctx.status === 'unauthenticated') {
    redirect('/portal/login');
  }
  if (ctx.status === 'missing_profile' || ctx.status === 'suspended') {
    redirect('/portal/dashboard');
  }
  if (!allowedRoles.includes(ctx.profile.role_code)) {
    redirect('/portal/unauthorized');
  }
  return ctx;
}

export async function requirePermissionForPage(
  permission: PermissionKey
): Promise<ActiveSession> {
  await connection();
  const ctx = await getSessionContext();
  if (ctx.status === 'unconfigured' || ctx.status === 'unauthenticated') {
    redirect('/portal/login');
  }
  if (ctx.status === 'missing_profile' || ctx.status === 'suspended') {
    redirect('/portal/dashboard');
  }
  if (!hasPermission(ctx, permission)) {
    redirect('/portal/unauthorized');
  }
  return ctx;
}