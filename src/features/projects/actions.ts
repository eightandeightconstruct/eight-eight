'use server';

import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  addProjectMemberSchema,
  createProjectSchema,
  deleteProjectSchema,
  removeProjectMemberSchema,
  updateProjectSchema,
} from '@/lib/validations/projects';

export interface ProjectActionResult {
  ok: boolean;
  error?: string;
  data?: { id: string };
}

function getAuthError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return 'Authentication or permission check failed.';
}

function revalidateProjectPaths(projectId?: string) {
  revalidatePath('/portal/projects');
  if (projectId) revalidatePath(`/portal/projects/${projectId}`);
  revalidatePath('/portal/assignments');
  revalidatePath('/portal/field-reports');
  revalidatePath('/portal/dashboard');
}

export async function createProjectAction(
  rawInput: unknown
): Promise<ProjectActionResult> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = createProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid project details.',
    };
  }

  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('projects')
    .insert({
      name: v.name,
      client_name: v.clientName || null,
      site_location: v.siteLocation,
      description: v.description || null,
      status: v.status,
      department_id: v.departmentId ?? null,
      manager_id: v.managerId ?? null,
      created_by: actorId,
      start_date: v.startDate,
      target_end_date: v.targetEndDate ?? null,
      budget_ngn: v.budgetNgn,
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error
        ? `Could not create project (${error.code ?? 'error'}): ${error.message}`
        : 'Could not create project.',
    };
  }

  if (v.managerId) {
    const { error: memberError } = await supabase.from('project_members').upsert(
      {
        project_id: data.id,
        profile_id: v.managerId,
        member_role: 'Project Lead',
        added_by: actorId,
      },
      { onConflict: 'project_id,profile_id' }
    );
    if (memberError) {
      revalidateProjectPaths(data.id);
      return {
        ok: false,
        data: { id: data.id },
        error: `Project created, but could not assign project lead (${memberError.code ?? 'error'}): ${memberError.message}`,
      };
    }
  }

  revalidateProjectPaths(data.id);
  return { ok: true, data: { id: data.id } };
}

export async function updateProjectAction(
  rawInput: unknown
): Promise<ProjectActionResult> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = updateProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid project details.',
    };
  }

  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('projects')
    .update({
      name: v.name,
      client_name: v.clientName || null,
      site_location: v.siteLocation,
      description: v.description || null,
      status: v.status,
      department_id: v.departmentId ?? null,
      manager_id: v.managerId ?? null,
      start_date: v.startDate,
      target_end_date: v.targetEndDate ?? null,
      budget_ngn: v.budgetNgn,
      updated_at: new Date().toISOString(),
    })
    .eq('id', v.projectId)
    .select('id')
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: error
        ? `Could not update project (${error.code ?? 'error'}): ${error.message}`
        : 'Project not found.',
    };
  }

  if (v.managerId) {
    const { error: memberError } = await supabase.from('project_members').upsert(
      {
        project_id: data.id,
        profile_id: v.managerId,
        member_role: 'Project Lead',
        added_by: actorId,
      },
      { onConflict: 'project_id,profile_id' }
    );
    if (memberError) {
      revalidateProjectPaths(data.id);
      return {
        ok: false,
        data: { id: data.id },
        error: `Project updated, but could not assign project lead (${memberError.code ?? 'error'}): ${memberError.message}`,
      };
    }
  }

  revalidateProjectPaths(data.id);
  return { ok: true, data: { id: data.id } };
}

export async function deleteProjectAction(
  rawInput: unknown
): Promise<ProjectActionResult> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid project ID.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('projects')
    .delete()
    .eq('id', parsed.data.projectId)
    .select('id')
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: error
        ? `Could not delete project (${error.code ?? 'error'}): ${error.message}`
        : 'Project not found.',
    };
  }

  revalidateProjectPaths(parsed.data.projectId);
  return { ok: true, data: { id: data.id } };
}

export async function addProjectMemberAction(
  rawInput: unknown
): Promise<ProjectActionResult> {
  let actorId: string;
  try {
    const session = await requireRole(['CEO', 'ADMIN']);
    actorId = session.userId;
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = addProjectMemberSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid member data.',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('project_members').upsert(
    {
      project_id: parsed.data.projectId,
      profile_id: parsed.data.profileId,
      member_role: parsed.data.memberRole,
      added_by: actorId,
    },
    { onConflict: 'project_id,profile_id' }
  );

  if (error) {
    return {
      ok: false,
      error: `Could not assign team member (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateProjectPaths(parsed.data.projectId);
  return { ok: true, data: { id: parsed.data.projectId } };
}

export async function removeProjectMemberAction(
  rawInput: unknown
): Promise<ProjectActionResult> {
  try {
    await requireRole(['CEO', 'ADMIN']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = removeProjectMemberSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid member request.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('project_members')
    .delete()
    .eq('project_id', parsed.data.projectId)
    .eq('profile_id', parsed.data.profileId);

  if (error) {
    return {
      ok: false,
      error: `Could not remove member (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateProjectPaths(parsed.data.projectId);
  return { ok: true, data: { id: parsed.data.projectId } };
}